import { getGameContent } from '../data/contentStore.js';
import { soundEngine } from '../audio/soundEngine.js';
import { createArtistImage, getPhotoFallbackSvg } from './placeholders.js';
import { DvdFloater } from './dvdFloater.js';
import { WILDCARD_DEFS, getWildcardRules, openWildcardMinigame } from './wildcards.js';

function escapeHtml(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export class Phase1Controller {
  constructor({
    container,
    dvdLayer,
    modalOverlay,
    artist,
    answeredIds,
    isPausedFn,
    onVisibilityChange,
    onShowModal,
    onComplete,
    onProgress,
    checkpoint,
  }) {
    this.container = container;
    this.dvdLayer = dvdLayer;
    this.modalOverlay = modalOverlay;
    this.artist = artist;
    this.answeredIds = answeredIds;
    this.isPausedFn = isPausedFn;
    this.onVisibilityChange = onVisibilityChange;
    this.onShowModal = onShowModal;
    this.onComplete = onComplete;
    this.onProgress = onProgress;

    this.baseQuestions = [...(getGameContent().questions[artist.id] || [])];
    this.questions = [...this.baseQuestions];
    this.optionOrders = this.questions.map((question) => this.shuffleOrder(question.options.length));

    this.qIndex = Math.min(this.questions.length, Math.max(0, checkpoint?.questionIndex || 0));
    this.visibilityGoal = 350;
    this.minVisibilityToPass = 200;
    this.visibility = Math.min(this.visibilityGoal, Math.max(0, checkpoint?.visibility || 0));
    this.failedQueue = [];
    this.retryCountById = new Map();

    // Estado por pregunta
    this.attemptsUsed = 0;
    this.eliminatedOptions = new Set();
    this.shieldActive = false;
    this.shieldConsumed = false;
    this.doublePointsActive = false;
    this.questionLocked = false;

    // Las ayudas se vuelven algo más exigentes cada cuatro niveles.
    this.wildcardRules = getWildcardRules(artist.level || 1);
    this.wildcardCooldownSec = this.wildcardRules.cooldownSec;
    this.usedWildcards = new Set();
    this.cooldownTimer = null;

    this.dvdFloater = null;
  }

  start() {
    this.onVisibilityChange(this.visibility, this.visibilityGoal);
    this.render();
    this.startWildcardCooldown();

    this.dvdFloater = new DvdFloater({
      layerEl: this.dvdLayer,
      artist: this.artist,
      isPausedFn: this.isPausedFn,
      onShowFactModal: (fact, onClose) => {
        const gained = this.addVisibility(35);
        this.onShowModal({
          badge: `✨ Dato sobre ${this.artist.name}`,
          title: gained > 0 ? `¡Atrapaste el rostro luminoso! (+${gained} Visibilidad)` : '¡Atrapaste el rostro luminoso! (Visibilidad al máximo)',
          body: `<p class="fact-text">${fact}</p>`,
          buttonText: '¡Genial, seguir jugando!',
          onClose,
        });
      },
    });
    this.dvdFloater.start();
  }

  startWildcardCooldown() {
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    this.cooldownTimer = setInterval(() => {
      if (this.isPausedFn()) return;
      if (this.wildcardCooldownSec > 0) {
        this.wildcardCooldownSec -= 1;
        this.updateWildcardButtons();
        if (this.wildcardCooldownSec === 0) {
          clearInterval(this.cooldownTimer);
          this.cooldownTimer = null;
        }
      }
    }, 1000);
  }

  shuffleOrder(length) {
    const order = Array.from({ length }, (_, index) => index);
    for (let index = order.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    return order;
  }

  addVisibility(amount) {
    const prev = this.visibility;
    this.visibility = Math.min(this.visibilityGoal, Math.max(0, prev + amount));
    this.onVisibilityChange(this.visibility, this.visibilityGoal);
    return this.visibility - prev;
  }

  render() {
    const q = this.questions[this.qIndex];
    if (!q) {
      if (this.failedQueue.length > 0) {
        const toRetry = this.failedQueue.splice(0, this.failedQueue.length);
        toRetry.forEach((item) => {
          this.questions.push({ ...item, isRetry: true });
          this.optionOrders.push(this.shuffleOrder(item.options.length));
        });
        if (this.visibility < this.minVisibilityToPass) {
          this.onShowModal({
            badge: '⚠️ META DE VISIBILIDAD',
            title: `Necesitas ${this.minVisibilityToPass} puntos para avanzar`,
            body: `<p>Tienes <strong>${this.visibility} puntos de Visibilidad</strong> y necesitas al menos <strong>${this.minVisibilityToPass}</strong> para pasar a la Fase 2.</p><p>Reintenta las preguntas que fallaste para sumar los puntos que faltan.</p>`,
            buttonText: 'Reintentar preguntas',
            onClose: () => this.render(),
          });
          return;
        }
        this.render();
        return;
      }

      if (this.visibility < this.minVisibilityToPass) {
        this.onShowModal({
          badge: '⚠️ META DE VISIBILIDAD',
          title: `Necesitas ${this.minVisibilityToPass} puntos para avanzar`,
          body: `<p>Alcanzaste <strong>${this.visibility} puntos de Visibilidad</strong>, pero necesitas un mínimo de <strong>${this.minVisibilityToPass}</strong> para pasar a la Fase 2.</p><p>Intenta nuevamente el cuestionario de ${escapeHtml(this.artist.name)}.</p>`,
          buttonText: 'Reintentar Fase 1',
          onClose: () => {
            this.questions = [...this.baseQuestions];
            this.optionOrders = this.questions.map((question) => this.shuffleOrder(question.options.length));
            this.qIndex = 0;
            this.failedQueue = [];
            this.retryCountById.clear();
            this.render();
          },
        });
        return;
      }

      this.finishPhase();
      return;
    }

    const maipuBanner = this.artist.isMaipuLocal
      ? `<div class="maipu-spotlight">📍 PROTAGONISTA LOCAL: Orgullo de Maipú — la misma comuna de nuestro colegio</div>`
      : '';
    const coverCards = [];
    if (this.artist.files.singleCover || this.artist.files.albumCover) {
      coverCards.push({
        cover: this.artist.files.singleCover || this.artist.files.albumCover,
        label: this.artist.featuredSingle ? 'Single destacado' : 'Disco destacado',
        title: this.artist.featuredSingle || this.artist.featuredAlbum || this.artist.albumTitle,
      });
    }
    (this.artist.additionalAlbums || []).forEach((album) => coverCards.push(album));
    const coverCardsMarkup = coverCards.map((album, index) => `
      <div class="album-cover-card">
        <div id="album-cover-slot-${index}" class="album-cover-image"></div>
        <div><small>${album.label || 'Disco destacado'}</small><strong>${album.title}</strong></div>
      </div>
    `).join('');

    this.container.innerHTML = `
      <div class="phase1-layout">
        <aside class="artist-stage-card">
          <div class="decor-chip">${this.artist.decorLabel}</div>
          <div id="artist-photo-slot" class="artist-photo-frame"></div>
          ${coverCardsMarkup ? `<div class="featured-albums">${coverCardsMarkup}</div>` : ''}
          <div class="artist-meta">
            <h2>${this.artist.name}</h2>
            <p class="artist-origin">${this.artist.origin} • ${this.artist.genre}</p>
            <p class="artist-tagline">${this.artist.tagline}</p>
            <div class="symbol-row">${this.artist.symbols.map((s) => `<span>${s}</span>`).join('')}</div>
          </div>
        </aside>

        <section class="question-panel">
          ${maipuBanner}
          <div class="question-header">
            <span class="q-counter">Desafío ${this.qIndex + 1} de ${this.questions.length}${q.isRetry ? ' (Reintento)' : ''}</span>
            <span class="q-no-timer">🕊️ Sin límite de tiempo — lee con calma</span>
          </div>

          <div class="context-box">
            <div class="box-label">💡 Contexto</div>
            <p>${escapeHtml(q.context)}</p>
            <div id="extra-hint-box" class="extra-hint ${this.shieldActive ? '' : 'hidden'}">
              🛡️ <strong>Pista protectora:</strong> ${this.wildcardRules.hintText} Tu próximo intento fallido no consume tu oportunidad.
            </div>
          </div>

          <div class="question-box">
            <div class="box-label">❓ Pregunta directa</div>
            <h3>${escapeHtml(q.question)}</h3>
            <div id="active-buffs" class="active-buffs">
              ${this.doublePointsActive ? '<span class="buff-pill">🎧 Puntos x2 activo</span>' : ''}
              ${this.shieldActive ? '<span class="buff-pill">📤 Escudo activo</span>' : ''}
            </div>
            <div id="options-list" class="options-list"></div>
            <div id="q-feedback" class="q-feedback hidden" role="status" aria-live="polite"></div>
          </div>

          <div class="wildcards-bar">
            <div class="wildcards-title">Ayudas del juego</div>
            <p class="wildcards-help">Se activan tras ${this.wildcardRules.cooldownSec} s. Puedes usar hasta ${this.wildcardRules.maxUses} ayudas en este nivel; los minijuegos suben suavemente de dificultad durante la campaña.</p>
            <div id="wildcards-grid" class="wildcards-grid"></div>
          </div>
        </section>
      </div>
    `;

    const photoSlot = this.container.querySelector('#artist-photo-slot');
    photoSlot.appendChild(
      createArtistImage(
        this.artist.files.photo,
        getPhotoFallbackSvg(this.artist),
        this.artist.name,
        'artist-photo-img'
      )
    );

    coverCards.forEach((album, index) => {
      this.container.querySelector(`#album-cover-slot-${index}`).appendChild(
        createArtistImage(
          album.cover,
          getPhotoFallbackSvg(this.artist),
          `Portada de ${album.title}`,
          'album-cover-img'
        )
      );
    });

    this.renderOptions(q);
    this.updateWildcardButtons();
  }

  renderOptions(q) {
    const list = this.container.querySelector('#options-list');
    list.innerHTML = '';

    this.optionOrders[this.qIndex].forEach((idx, visualIndex) => {
      const optText = q.options[idx];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.dataset.index = String(idx);
      btn.innerHTML = `<span class="opt-letter">${String.fromCharCode(65 + visualIndex)}</span><span>${escapeHtml(optText)}</span>`;

      if (this.eliminatedOptions.has(idx)) {
        btn.disabled = true;
        btn.classList.add('eliminated');
      }

      btn.addEventListener('click', () => this.handleOptionClick(idx, btn));
      list.appendChild(btn);
    });
  }

  handleOptionClick(idx, btn) {
    if (this.questionLocked || this.isPausedFn()) return;
    const q = this.questions[this.qIndex];
    const feedbackEl = this.container.querySelector('#q-feedback');

    if (idx === q.correctIndex) {
      this.questionLocked = true;
      btn.classList.add('correct');
      soundEngine.playSfx('correct');

      let pts = this.attemptsUsed === 0 ? 70 : 40;
      if (this.shieldConsumed) pts = Math.min(pts, 40);
      if (this.doublePointsActive) pts *= 2;

      this.answeredIds.add(q.id);
      const gained = this.addVisibility(pts);

      feedbackEl.className = 'q-feedback success';
      feedbackEl.innerHTML = `✅ ${escapeHtml(q.feedback)}${this.sourceMarkup(q)} <strong>(+${gained} Visibilidad)</strong>`;
      feedbackEl.classList.remove('hidden');

      setTimeout(() => this.advanceQuestion(), 1450);
    } else {
      soundEngine.playSfx('wrong');
      this.eliminatedOptions.add(idx);
      btn.disabled = true;
      btn.classList.add('wrong');

      if (this.shieldActive && !this.shieldConsumed) {
        this.shieldConsumed = true;
        feedbackEl.className = 'q-feedback retry';
        feedbackEl.textContent = '🛡️ El escudo absorbió este error. Lee de nuevo el contexto y prueba otra opción.';
        feedbackEl.classList.remove('hidden');
        this.updateWildcardButtons();
      } else if (this.attemptsUsed === 0) {
        this.attemptsUsed = 1;
        const lost = Math.abs(this.addVisibility(-20));
        feedbackEl.className = 'q-feedback retry';
        feedbackEl.innerHTML = `${this.shieldActive ? '🛡️ ¡Escudo usado! ¡Casi! ' : '😅 ¡Casi! '}Inténtalo de nuevo (segunda oportunidad). <strong>(-${lost} Visibilidad)</strong>`;
        feedbackEl.classList.remove('hidden');
        this.updateWildcardButtons();
      } else {
        // Segundo fallo: mostrar respuesta correcta y avanzar
        this.questionLocked = true;
        const correctBtn = this.container.querySelector(`.option-btn[data-index="${q.correctIndex}"]`);
        if (correctBtn) correctBtn.classList.add('correct');

        const lost = Math.abs(this.addVisibility(-30));
        const retries = this.retryCountById.get(q.id) || 0;
        if (retries < 2) {
          this.retryCountById.set(q.id, retries + 1);
          this.failedQueue.push(q);
        } else {
          this.answeredIds.add(q.id);
        }

        feedbackEl.className = 'q-feedback info';
        feedbackEl.innerHTML = `💡 Respuesta correcta marcada arriba. ${escapeHtml(q.feedback)}${this.sourceMarkup(q)} <strong>(-${lost} Visibilidad)</strong>`;
        feedbackEl.classList.remove('hidden');

        setTimeout(() => this.advanceQuestion(), 2100);
      }
    }
  }

  sourceMarkup(question) {
    if (!question.source || !/^https:\/\//i.test(question.source.url || '')) return '';
    try {
      const url = new URL(question.source.url);
      if (url.protocol !== 'https:') return '';
      return ` <a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">Fuente: ${escapeHtml(question.source.title || 'consultar')}</a>`;
    } catch { return ''; }
  }

  advanceQuestion() {
    this.qIndex += 1;
    this.attemptsUsed = 0;
    this.eliminatedOptions.clear();
    this.shieldActive = false;
    this.shieldConsumed = false;
    this.doublePointsActive = false;
    this.questionLocked = false;
    this.onProgress?.({ questionIndex: this.qIndex, visibility: this.visibility });
    this.render();
  }

  updateWildcardButtons() {
    const grid = this.container.querySelector('#wildcards-grid');
    if (!grid) return;
    grid.innerHTML = '';

    WILDCARD_DEFS.forEach((wc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const used = this.usedWildcards.has(wc.id);
      const locked = this.wildcardCooldownSec > 0;
      const useLimitReached = this.usedWildcards.size >= this.wildcardRules.maxUses && !used;
      const needsAttempt = wc.id === 'playlist' && this.wildcardRules.band === 2 && this.attemptsUsed === 0;
      btn.className = `wildcard-btn ${used ? 'used' : locked || needsAttempt || useLimitReached ? 'charging' : 'ready'}`;
      btn.disabled = used || locked || this.questionLocked || needsAttempt || useLimitReached;

      let statusText = wc.id === 'playlist'
        ? `Elimina ${this.wildcardRules.eliminateCount} ${this.wildcardRules.eliminateCount === 1 ? 'opción' : 'opciones'}`
        : wc.effectLabel;
      if (used) statusText = 'Usado en este nivel';
      else if (locked) statusText = `⏳ Disponible en ${this.wildcardCooldownSec}s`;
      else if (useLimitReached) statusText = 'Ya alcanzaste el límite de ayudas de este nivel';
      else if (needsAttempt) statusText = 'Disponible después de tu primer intento';

      btn.innerHTML = `
        <span class="wc-icon">${wc.icon}</span>
        <span class="wc-text">
          <strong>${wc.name}</strong>
          <small>${statusText}</small>
        </span>
      `;

      btn.addEventListener('click', () => this.activateWildcard(wc.id));
      grid.appendChild(btn);
    });
  }

  activateWildcard(wildcardId) {
    if (this.wildcardCooldownSec > 0 || this.usedWildcards.size >= this.wildcardRules.maxUses || this.usedWildcards.has(wildcardId) || this.questionLocked) return;
    this.usedWildcards.add(wildcardId);
    this.updateWildcardButtons();

    openWildcardMinigame(wildcardId, this.modalOverlay, this.isPausedFn, (won) => {
      if (!won) {
        requestAnimationFrame(() => this.container.querySelector('#options-list .option-btn:not(:disabled)')?.focus());
        return;
      }
      if (wildcardId === 'share') {
        this.shieldActive = true;
      } else if (wildcardId === 'stream') {
        this.doublePointsActive = true;
      } else if (wildcardId === 'playlist') {
        const q = this.questions[this.qIndex];
        const wrongIndices = [0, 1, 2, 3].filter(
          (i) => i !== q.correctIndex && !this.eliminatedOptions.has(i)
        );
        wrongIndices.slice(0, this.wildcardRules.eliminateCount).forEach((i) => this.eliminatedOptions.add(i));
      }
      this.render();
      requestAnimationFrame(() => {
        const nextControl = this.container.querySelector('#wildcards-grid button:not(:disabled)')
          || this.container.querySelector('#options-list .option-btn:not(:disabled)');
        nextControl?.focus();
      });
    }, this.artist.level || 1);
  }

  finishPhase() {
    this.destroy();
    this.onComplete(this.visibility);
  }

  destroy() {
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    if (this.dvdFloater) {
      this.dvdFloater.destroy();
      this.dvdFloater = null;
    }
  }
}
