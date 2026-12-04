# Investigación: cuestionarios y minijuegos

Revisión inicial para Rompe el Algoritmo Maipú, pensado para 7.º básico. Es una propuesta de diseño basada en fuentes consultadas; falta pilotearla con estudiantes y contrastar las preguntas musicales con la docente.

## Hallazgos del código

- Hay 60 preguntas, cinco por artista. Las preguntas conservan el orden definido en `src/data/questions.js`; el juego mezcla las alternativas al iniciar la partida.
- Las 60 respuestas correctas son más largas que el promedio de sus distractores. En promedio tienen 1,64 veces la longitud. La longitud es una pista real para adivinar, aunque la letra de la respuesta cambia al mezclarse.
- Varios distractores son bromas imposibles o absolutos. Se pueden descartar sin conocer el tema.
- Los índices de respuesta correcta están guardados como opción 0 en todas las preguntas. La mezcla cambia la letra visible, pero el orden en el archivo sigue uniforme.
- El contenido actual no incluye fuentes. Varias preguntas afirman hechos sobre la industria o algoritmos sin indicar evidencia.
- El objetivo del juego se relaciona con Música y apreciación crítica, pero algunas preguntas preguntan generalizaciones de marketing/tecnología y evalúan si el estudiante adivina la moraleja.

## Recomendación para las preguntas

1. Definir un objetivo observable por pregunta: identificar un rasgo musical, interpretar un testimonio, reconocer un contexto de circulación o aplicar escucha activa.
2. Separar hechos biográficos de interpretación. Un dato concreto requiere una fuente que lo respalde; una lectura crítica debe formularse como interpretación, no como hecho universal.
3. Mantener solo afirmaciones que una fuente real respalde. Citar medio/organización, título, fecha y URL. Si no hay respaldo, retirar o reformular; no llenar la respuesta con una fuente que no acredita esa frase.
4. Redactar cuatro alternativas paralelas: misma categoría, tono y gramática, extensión cercana, una sola respuesta defendible y distractores posibles. Evitar opciones de broma, absolutos, pistas morales y palabras copiadas solo en la respuesta correcta.
5. Dar retroalimentación breve que explique por qué la correcta responde la pregunta y, si es útil, qué confusión representa un distractor. Mostrar la fuente para que el estudiante pueda seguir aprendiendo.
6. Probar las preguntas con estudiantes y docente; revisar qué opciones eligen y si pueden acertar sin leer el contexto. Las estadísticas de dificultad ayudan a detectar distractores que nadie selecciona.

El diagnóstico de extensión no debe “arreglarse” agregando relleno a las alternativas incorrectas. Hay que reescribir cada conjunto en torno a un hecho comprobable y alternativas que representen confusiones auténticas.

## Progresión del minijuego de ritmo

El juego ya escalaba por nivel: la velocidad pasa de 250 a 380 px/s, el intervalo entre notas baja de 740 a 465 ms, y la duración sube de 32 a 42 s. La meta anterior solo subía de 60% a 65%. El margen de acierto en pantalla es el mismo en píxeles, aunque la ventana equivalente en tiempo se vuelve más estrecha con la velocidad.

**Límite actual:** `phase2.js` genera notas con un intervalo fijo y elige carril al azar. Los `bpm` de artistas se usan en el sintetizador de respaldo (`soundEngine.js`); no sincronizan las notas del minijuego con el video de YouTube. Por eso, hoy se parece a un juego de reacción con notas musicales, no a una transcripción sincronizada con cada canción. Para afirmar que sigue los BPM reales se necesitarían tempo verificado y una secuencia de notas por canción; las playlists no tienen un solo BPM.

En la prueba local, la meta ahora avanza gradualmente en cada nivel: **60, 61, 62, 64, 65, 66, 68, 69, 70, 72, 74 y 75%**. Conserva los cambios graduales de velocidad/densidad ya definidos. Es un ajuste inicial para pilotear; no hay datos suficientes aún para afirmar que esta curva sea la dificultad ideal.

Antes de añadir dificultad conviene explicar claramente el error y la meta. Mantener las mismas cuatro teclas y señales visuales; subir poco a poco la densidad, la complejidad temporal y los cambios de carril. No estrechar mucho el margen de acierto sin medir primero latencia y facilidad de uso en teléfonos. Ofrecer práctica breve y permitir reintentar solo esta fase, como ya ocurre.

### ¿Un minijuego distinto por nivel?

No lo recomiendo para los 12 niveles. La actividad principal es escuchar, comprender y discutir música; cambiar reglas cada nivel consumiría tiempo explicando controles y desviaría atención del cuestionario. La teoría de aprendizaje multimedia también advierte que material atractivo pero irrelevante puede competir con el objetivo de aprendizaje. Esta aplicación de los principios al juego es una inferencia de diseño, no un resultado experimental sobre este proyecto.

Mejor conservar un minijuego central y cambiar sus patrones gradualmente. Para que el cierre aporte directamente a Música, se puede probar un desafío final corto de “curaduría”: escuchar dos fragmentos licenciados/integrados por enlaces, comparar elementos de sonido y elegir qué rasgo permite distinguirlos, con una explicación. Otra opción es un “detective de fuentes” que identifica qué entrevista o crédito respalda una afirmación del cuestionario. Estos formatos solo valen la pena si reutilizan contenido verificado y el docente considera que apoyan el objetivo.

## Fuentes de diseño

- Gottlieb et al. (2023), [Educator's blueprint: A how-to guide for developing high-quality multiple-choice questions](https://pmc.ncbi.nlm.nih.gov/articles/PMC9873868/): objetivo claro, opciones paralelas y plausibles, explicaciones y revisión después de usar los ítems.
- Little & Bjork (2015), [Optimizing multiple-choice tests as tools for learning](https://pubmed.ncbi.nlm.nih.gov/25123774/): alternativas incorrectas competitivas pueden estimular discriminación y recuperación de información; respalda evitar distractores absurdos.
- Mayer, [Multimedia Learning](https://www.cambridge.org/core/books/multimedia-learning/7A62F072A71289E1E262980CB026A3F9/listing): coherencia (retirar material irrelevante) y segmentación (permitir avanzar al ritmo del estudiante). Su aplicación al minijuego aquí es una inferencia.
- Zanto et al. (2024), [Digital rhythm training improves reading fluency in children](https://onlinelibrary.wiley.com/doi/10.1111/desc.13473): un juego de ritmo infantil aumenta complejidad temporal, espacial y memoria según progreso, y puede bajar dificultad cuando el desempeño cae. Es un estudio de entrenamiento rítmico/lectura; no demuestra que esta mecánica mejore aprendizaje musical en este curso.

## Pendiente de validación pedagógica

- Los códigos citados sí existen en el Currículum Nacional del Mineduc: MU07 OA 01 (escucha y expresión de impresiones), MU07 OA 02 (elementos y procedimientos musicales) y MU07 OA 07 (rol social/contextos/personas). La alineación concreta de cada pregunta todavía debe revisarse con la docente y con cada objetivo, no basta con poner los códigos. Referencias: [OA 01](https://www.curriculumnacional.cl/614/w3-article-70586.html), [OA 02](https://www.curriculumnacional.cl/curriculum/7o-basico-2o-medio/musica/7-basico/mu07-oa-02), [OA 07](https://www.curriculumnacional.cl/614/w3-article-70592.html).
- Usar primero la investigación y entrevistas verificadas del paquete `docs/cuestionarios-para-revision.md`; no incorporar cifras de Ruidosa o USC sin revisar el estudio y su población/año.
- Piloto: observar si se entiende la meta de aprobación, si el error se percibe y se aprende, cuánto demora cada nivel, y si la dificultad permite jugar con teclado y pantalla táctil.
