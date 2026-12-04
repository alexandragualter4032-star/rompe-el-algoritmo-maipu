import { soundEngine } from '../audio/soundEngine.js';
import { createArtistImage, getPhotoFallbackSvg } from './placeholders.js';

const LANES = [
  { key: 'a', label: 'A', hand: 'Izq' },
  { key: 's', label: 'S', hand: 'Izq' },
  { key: 'k', label: 'K', hand: 'Der' },
  { key: 'l', label: 'L', hand: 'Der' },
];
const ARROW_LANES = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
const LANE_ARROWS = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];

export class Phase2Controller {
  constructor({ container, artist, isPausedFn, onSuccess, onRetryNeeded }) {
    this.container = container;
    this.artist = artist;
    this.isPausedFn = isPausedFn;
    this.onSuccess = onSuccess;
    this.onRetryNeeded = onRetryNeeded;

    this.trackHeight = 420;
    this.hitLineY = 355;
    this.hitWindowPx = 52; // Margen generoso para 12-13 años

    this.notes = [];
    this.activeHolds = new Map();
    this.nextNoteId = 1;
    this.hits = 0;
    this.misses = 0;
    this.falsePresses = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.score = 0;

    this.countdownSec = 3;
    this.songElapsedMs = 0;
    this.songDurationMs = artist.rhythm.durationSec * 1000;
    this.spawnAccumMs = 0;
    this.rafId = null;
    this.lastTime = null;
    this.finished = false;
    this.countdownTimer = null;
    this.lastSpawnWasChord = false;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleWindowBlur = this.handleWindowBlur.bind(this);
  }

  start() {
    this.render();
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    this.startCountdown();
  }

  render() {
    const minPct = this.artist.rhythm.minApprovalPct;
    const musicTitle = this.artist.featuredSingle || this.artist.video?.title
      || this.artist.featuredAlbum || this.artist.albumTitle;
    this.container.innerHTML = `
      <div class="phase2-layout">
        <div class="rhythm-sidebar">
          <div id="rhythm-art" class="rhythm-art-box"></div>
          <h3>${this.artist.name}</h3>
          <p class="rhythm-song-tag">🎵 ${musicTitle}</p>
          <div class="rhythm-stats">
            <div class="stat-box"><span>Combo</span><strong id="r-combo">0</strong></div>
            <div class="stat-box"><span>Aciertos</span><strong id="r-hits">0</strong></div>
            <div class="stat-box"><span>Errores</span><strong id="r-errors">0</strong></div>
          </div>
          <div class="approval-box">
            <div class="approval-labels">
              <span>Aprobación</span>
              <span id="r-approval-text">100% (Meta: ${minPct}%)</span>
            </div>
            <div class="approval-bar">
              <div id="r-approval-fill" class="approval-fill" style="width: 100%"></div>
              <div class="approval-target-line" style="left: ${minPct}%"></div>
            </div>
          </div>
          <div class="song-time-wrap">
            <span>⏱️ Tiempo restante: <strong id="r-time-left">${this.artist.rhythm.durationSec}s</strong></span>
          </div>
          <div id="r-feedback-banner" class="r-feedback-banner" role="status" aria-live="polite">Prepárate…</div>
        </div>

        <div class="rhythm-board-wrap">
          <p class="rhythm-controls-help" id="rhythm-instructions">Usa A, S, K, L o las flechas. ${this.artist.level >= 3 ? 'Mantén la tecla o el botón en notas largas hasta que pase la cola.' : ''} ${this.artist.level >= 5 ? 'En notas dobles, pulsa ambos carriles casi al mismo tiempo.' : ''}</p>
          <div id="rhythm-countdown" class="rhythm-countdown">3</div>
          <div id="rhythm-track" class="rhythm-track" style="height: ${this.trackHeight}px">
            <div class="hit-zone-bar" style="top: ${this.hitLineY - 22}px"></div>
            <div class="lanes-grid">
              ${LANES.map(
                (lane, i) => `
                <div class="lane" data-lane="${i}">
                  <div class="lane-notes" id="lane-notes-${i}"></div>
                  <button type="button" class="lane-receptor" data-lane="${i}"
                    aria-label="Carril ${lane.label}, lado ${lane.hand.toLowerCase()}; activar al llegar la nota"
                    aria-describedby="rhythm-instructions" aria-keyshortcuts="${lane.label} ${LANE_ARROWS[i]}">
                    <span class="key-cap">${lane.label}</span>
                    <small>${lane.hand}</small>
                  </button>
                </div>`
              ).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const artBox = this.container.querySelector('#rhythm-art');
    artBox.appendChild(
      createArtistImage(
        this.artist.files.singleCover || this.artist.files.albumCover || this.artist.files.photo,
        getPhotoFallbackSvg(this.artist),
        this.artist.files.singleCover || this.artist.files.albumCover
          ? `Portada de ${this.artist.featuredSingle || this.artist.featuredAlbum || this.artist.albumTitle}` : this.artist.name,
        'rhythm-art-img'
      )
    );

    this.container.querySelectorAll('.lane-receptor').forEach((btn) => {
      const laneIdx = Number(btn.dataset.lane);
      btn.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        btn.setPointerCapture?.(event.pointerId);
        this.pressLane(laneIdx, `pointer:${event.pointerId}`);
      });
      btn.addEventListener('pointerup', (event) => this.releaseLane(laneIdx, `pointer:${event.pointerId}`));
      btn.addEventListener('pointercancel', (event) => this.releaseLane(laneIdx, `pointer:${event.pointerId}`));
      btn.addEventListener('click', (event) => {
        // Native keyboard activation has detail 0; pointer input was handled on pointerdown.
        if (event.detail === 0 && !this.buttonKeyActive && !this.suppressButtonClick) this.pressLane(laneIdx, `button:${laneIdx}`);
      });
    });
  }

  startCountdown() {
    const cdEl = this.container.querySelector('#rhythm-countdown');
    soundEngine.playSfx('tick');

    this.countdownTimer = setInterval(() => {
      if (this.isPausedFn() || this.finished) return;
      this.countdownSec -= 1;
      if (this.countdownSec > 0) {
        cdEl.textContent = String(this.countdownSec);
        soundEngine.playSfx('tick');
      } else if (this.countdownSec === 0) {
        cdEl.textContent = '¡SUENA!';
        soundEngine.playSfx('win');
      } else {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
        cdEl.classList.add('hidden');
        this.setFeedback('¡Sigue las notas y cuida el pulso!', 'neutral');
        this.startLoop();
      }
    }, 850);
  }

  startLoop() {
    this.lastTime = performance.now();
    const loop = (now) => {
      if (this.finished) return;
      const dtMs = Math.min(50, now - this.lastTime);
      this.lastTime = now;

      if (!this.isPausedFn()) {
        this.update(dtMs);
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  update(dtMs) {
    const dtSec = dtMs / 1000;
    this.songElapsedMs += dtMs;

    // Dejar de spawnear notas en los últimos 2.2 segundos para que terminen de caer
    if (this.songElapsedMs < this.songDurationMs - 2200) {
      this.spawnAccumMs += dtMs;
      if (this.spawnAccumMs >= this.artist.rhythm.spawnIntervalMs) {
        this.spawnAccumMs -= this.artist.rhythm.spawnIntervalMs;
        this.spawnNote();
      }
    }

    const speed = this.artist.rhythm.speedPxPerSec;
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const note = this.notes[i];
      note.y += speed * dtSec;
      for (const item of note.elements) {
        const offset = note.kind === 'hold' ? note.y - note.holdLength : note.y;
        item.el.style.transform = `translateY(${Math.round(offset)}px)`;
      }

      if (note.kind === 'hold' && note.activeHold && note.y - note.holdLength >= this.hitLineY) {
        this.completeNote(note, note.activeHold.headDistance);
        continue;
      }

      if (note.y > this.hitLineY + this.hitWindowPx + 18 && !note.activeHold && !note.chordTimer) {
        this.failNote(note, note.kind === 'hold' ? 'Mantén la nota hasta el final' : 'Nota perdida');
      }
    }

    const timeLeft = Math.max(0, Math.ceil((this.songDurationMs - this.songElapsedMs) / 1000));
    const timeEl = this.container.querySelector('#r-time-left');
    if (timeEl) timeEl.textContent = `${timeLeft}s`;

    if (this.songElapsedMs >= this.songDurationMs && this.notes.length === 0) {
      this.finishSong();
    }
  }

  spawnNote() {
    const level = this.artist.level;
    const holdChance = level >= 3 ? (level >= 9 ? 0.16 : 0.12) : 0;
    const chordChance = level >= 5 ? (level >= 9 ? 0.14 : 0.08) : 0;
    const roll = Math.random();
    const kind = chordChance && roll < chordChance && !this.lastSpawnWasChord
      ? 'chord'
      : holdChance && roll < chordChance + holdChance ? 'hold' : 'tap';
    this.lastSpawnWasChord = kind === 'chord';

    const firstLane = kind === 'chord' ? Math.floor(Math.random() * 2) : Math.floor(Math.random() * LANES.length);
    const lanes = kind === 'chord' ? [firstLane, 2 + Math.floor(Math.random() * 2)] : [firstLane];
    const labels = lanes.map((laneIdx) => LANES[laneIdx].label);
    const holdLength = kind === 'hold'
      ? Math.round(this.artist.rhythm.speedPxPerSec * (level >= 9 ? 0.68 : 0.54))
      : 0;
    const note = {
      id: this.nextNoteId++,
      lane: firstLane,
      lanes,
      kind,
      y: -36,
      holdLength,
      elements: [],
      pressedLanes: new Set(),
      chordTimer: null,
      activeHold: null,
    };

    for (const laneIdx of lanes) {
      const laneContainer = this.container.querySelector(`#lane-notes-${laneIdx}`);
      if (!laneContainer) continue;
      const el = document.createElement('div');
      el.className = `rhythm-note lane-color-${laneIdx}${kind === 'hold' ? ' is-hold' : ''}${kind === 'chord' ? ' is-chord' : ''}`;
      if (kind === 'hold') {
        el.innerHTML = `<span class="hold-tail lane-color-${laneIdx}"></span><span class="hold-head lane-color-${laneIdx}">${labels[0]} ↓</span>`;
        el.style.height = `${holdLength + 36}px`;
      } else {
        el.textContent = kind === 'chord' ? labels.join(' + ') : labels[0];
      }
      laneContainer.appendChild(el);
      note.elements.push({ lane: laneIdx, el });
    }
    if (note.elements.length === lanes.length) this.notes.push(note);
    else note.elements.forEach(({ el }) => el.remove());
  }

  handleKeyDown(e) {
    if (e.repeat || this.isPausedFn() || this.finished || this.countdownSec >= 0) return;
    if ((e.key === 'Enter' || e.code === 'Space') && e.target instanceof Element) {
      const button = e.target.closest('.lane-receptor');
      if (button) {
        e.preventDefault();
        const laneIdx = Number(button.dataset.lane);
        this.buttonKeyActive = `button:${laneIdx}`;
        this.pressLane(laneIdx, this.buttonKeyActive);
        return;
      }
    }
    const key = e.key.toLowerCase();
    const laneIdx = Object.hasOwn(ARROW_LANES, e.key)
      ? ARROW_LANES[e.key]
      : LANES.findIndex((l) => l.key === key);
    if (laneIdx !== -1) {
      e.preventDefault();
      this.pressLane(laneIdx, `key:${e.code || key}`);
    }
  }

  handleKeyUp(e) {
    if ((e.key === 'Enter' || e.code === 'Space') && this.buttonKeyActive) {
      const laneIdx = Number(this.buttonKeyActive.split(':')[1]);
      this.releaseLane(laneIdx, this.buttonKeyActive);
      this.buttonKeyActive = null;
      this.suppressButtonClick = true;
      setTimeout(() => { this.suppressButtonClick = false; }, 0);
      return;
    }
    const key = e.key.toLowerCase();
    const laneIdx = Object.hasOwn(ARROW_LANES, e.key)
      ? ARROW_LANES[e.key]
      : LANES.findIndex((lane) => lane.key === key);
    if (laneIdx !== -1) this.releaseLane(laneIdx, `key:${e.code || key}`);
  }

  triggerLane(laneIdx) {
    this.pressLane(laneIdx, `button:${laneIdx}`);
  }

  pressLane(laneIdx, source) {
    if (this.isPausedFn() || this.finished || this.countdownSec >= 0) return;

    const laneEl = this.container.querySelector(`.lane[data-lane="${laneIdx}"]`);
    const receptor = laneEl?.querySelector('.lane-receptor');

    // Buscar nota más cercana dentro de la zona de acierto en este carril
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (!n.lanes.includes(laneIdx) || n.pressedLanes.has(laneIdx)) continue;
      const dist = Math.abs(n.y - this.hitLineY);
      if (dist <= this.hitWindowPx && dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      const hitNote = this.notes[bestIdx];
      if (hitNote.kind === 'hold') {
        if (hitNote.activeHold) return;
        hitNote.activeHold = { source, lane: laneIdx, headDistance: bestDist };
        this.activeHolds.set(source, hitNote);
        hitNote.elements.forEach(({ el }) => el.classList.add('is-held'));
        receptor?.classList.add('hit-flash');
        this.setFeedback('¡Bien! Mantén la tecla hasta que pase la cola', 'good');
        return;
      }

      if (hitNote.kind === 'chord') {
        hitNote.pressedLanes.add(laneIdx);
        hitNote.elements.find((item) => item.lane === laneIdx)?.el.classList.add('chord-pressed');
        if (hitNote.pressedLanes.size === 1) {
          const expireChord = () => {
            if (this.isPausedFn()) {
              hitNote.chordTimer = setTimeout(expireChord, 100);
              return;
            }
            this.failNote(hitNote, 'Las notas dobles deben tocarse casi juntas');
          };
          hitNote.chordTimer = setTimeout(expireChord, 180);
          this.setFeedback(`Sigue con ${LANES[hitNote.lanes.find((lane) => lane !== laneIdx)].label}`, 'neutral');
          return;
        }
        this.completeNote(hitNote, bestDist);
        receptor?.classList.add('hit-flash');
        setTimeout(() => receptor?.classList.remove('hit-flash'), 140);
        return;
      }

      this.completeNote(hitNote, bestDist);
      receptor?.classList.add('hit-flash');
      setTimeout(() => receptor?.classList.remove('hit-flash'), 140);
    } else {
      // Penalización anti-machaqueo por tocar a destiempo
      this.falsePresses += 1;
      this.combo = 0;
      this.score = Math.max(0, this.score - 30);

      soundEngine.playSfx('miss');
      laneEl?.classList.add('error-flash');
      receptor?.classList.add('error-flash');
      setTimeout(() => {
        laneEl?.classList.remove('error-flash');
        receptor?.classList.remove('error-flash');
      }, 220);

      this.setFeedback('❌ ¡A destiempo! Solo toca cuando haya nota', 'bad');
      this.updateHud();
    }
  }

  releaseLane(laneIdx, source) {
    const note = this.activeHolds.get(source);
    if (!note || note.activeHold?.lane !== laneIdx || note.activeHold?.source !== source) return;
    if (note.y - note.holdLength >= this.hitLineY) {
      this.completeNote(note, note.activeHold.headDistance);
      return;
    }
    this.activeHolds.delete(source);
    this.failNote(note, 'Soltaste antes de que terminara la nota');
  }

  handleWindowBlur() {
    for (const [source, note] of this.activeHolds) {
      this.releaseLane(note.activeHold.lane, source);
    }
  }

  completeNote(note, distance) {
    if (!this.notes.includes(note)) return;
    if (note.chordTimer) clearTimeout(note.chordTimer);
    if (note.activeHold) this.activeHolds.delete(note.activeHold.source);
    note.elements.forEach(({ el }) => el.remove());
    this.notes.splice(this.notes.indexOf(note), 1);
    const count = note.kind === 'chord' ? 2 : 1;
    this.hits += count;
    this.combo += count;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += 100 * count + this.combo * 10;
    soundEngine.playSfx('hit');
    this.setFeedback(note.kind === 'hold' ? '🎵 ¡Buen sostén!' : distance < 22 ? '🔥 ¡PERFECTO!' : '✨ ¡BIEN!', 'good');
    this.updateHud();
  }

  failNote(note, message) {
    if (!this.notes.includes(note)) return;
    if (note.chordTimer) clearTimeout(note.chordTimer);
    if (note.activeHold) this.activeHolds.delete(note.activeHold.source);
    note.elements.forEach(({ el }) => el.remove());
    this.notes.splice(this.notes.indexOf(note), 1);
    this.misses += 1;
    this.combo = 0;
    soundEngine.playSfx('miss');
    this.setFeedback(message, 'bad');
    this.updateHud();
  }

  getApprovalPct() {
    const totalAttempts = this.hits + this.misses + this.falsePresses;
    if (totalAttempts === 0) return 100;
    return Math.round((this.hits / totalAttempts) * 100);
  }

  updateHud() {
    const comboEl = this.container.querySelector('#r-combo');
    const hitsEl = this.container.querySelector('#r-hits');
    const errEl = this.container.querySelector('#r-errors');
    const appText = this.container.querySelector('#r-approval-text');
    const appFill = this.container.querySelector('#r-approval-fill');

    const pct = this.getApprovalPct();
    const minPct = this.artist.rhythm.minApprovalPct;

    if (comboEl) comboEl.textContent = String(this.combo);
    if (hitsEl) hitsEl.textContent = String(this.hits);
    if (errEl) errEl.textContent = String(this.misses + this.falsePresses);
    if (appText) appText.textContent = `${pct}% (Meta: ${minPct}%)`;
    if (appFill) {
      appFill.style.width = `${pct}%`;
      appFill.classList.toggle('passing', pct >= minPct);
      appFill.classList.toggle('failing', pct < minPct);
    }
  }

  setFeedback(text, kind) {
    const el = this.container.querySelector('#r-feedback-banner');
    if (!el) return;
    el.textContent = text;
    el.className = `r-feedback-banner ${kind}`;
  }

  finishSong() {
    this.finished = true;
    this.cleanupListeners();

    const pct = this.getApprovalPct();
    const minPct = this.artist.rhythm.minApprovalPct;
    const totalAttempts = this.hits + this.misses + this.falsePresses;

    if (pct >= minPct) {
      soundEngine.playSfx('win');
      this.onSuccess({
        approvalPct: pct,
        hits: this.hits,
        maxCombo: this.maxCombo,
        score: this.score,
      });
    } else {
      soundEngine.playSfx('wrong');
      const neededHits = Math.max(1, Math.ceil((minPct / 100) * totalAttempts) - this.hits);
      this.onRetryNeeded({
        approvalPct: pct,
        minPct,
        neededHits,
        hits: this.hits,
        errors: this.misses + this.falsePresses,
      });
    }
  }

  cleanupListeners() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const note of this.notes) {
      if (note.chordTimer) clearTimeout(note.chordTimer);
    }
    this.activeHolds.clear();
  }

  destroy() {
    this.finished = true;
    this.cleanupListeners();
  }
}
