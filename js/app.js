// Основная логика интерактивного атласа мышц MuscleAtlas Pro
(function () {
  const state = {
    selectedMuscle: 'chest',
    selectedEquip: 'all',
    currentView: 'front',
    searchQuery: ''
  };

  const EQUIP_MAP = {};
  window.EQUIPMENT_TYPES.forEach(e => {
    EQUIP_MAP[e.id] = e;
  });

  function init() {
    renderQuickMuscleChips();
    renderEquipmentBar();
    bindAnatomyMapEvents();
    bindViewTabs();
    bindSearch();
    bindRotationControls();
    bindModals();
    selectMuscle('chest', false);
  }

  function bindRotationControls() {
    const grid = document.getElementById('exercisesGrid');
    if (!grid) return;

    const strip = document.createElement('div');
    strip.className = 'rotate-controls';
    strip.innerHTML = `
      <span class="rc-label">Вращать биомеханику:</span>
      <button class="rc-btn active" data-yaw="0">Профиль</button>
      <button class="rc-btn" data-yaw="45">Под 45°</button>
      <button class="rc-btn" data-yaw="180">Другая сторона</button>
      <button class="rc-btn" data-yaw="315">Под −45°</button>
      <span class="rc-sep"></span>
      <span class="rc-angle" id="rotateAngle">0°</span>
      <span class="rc-hint">Подсказка: тяните мышью по рисунку, чтобы покрутить его в любую сторону</span>
    `;
    grid.parentNode.insertBefore(strip, grid);

    const viewLabels = {
      0: 'боковой профиль',
      45: 'под углом 45°',
      180: 'профиль с другой стороны',
      315: 'под углом −45°'
    };
    const angleLabel = document.getElementById('rotateAngle');

    strip.querySelectorAll('.rc-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const deg = Number(btn.dataset.yaw);
        window.VideoAnimator.orbitAllTo(deg);
        strip.querySelectorAll('.rc-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.yaw === btn.dataset.yaw);
        });
        angleLabel.textContent = `${deg}° — ${viewLabels[deg]}`;
      });
    });

    // Подпись текущего угла при свободном перетаскивании мышью
    setInterval(() => {
      let shown = false;
      window.VideoAnimator.forEachPlayer(p => {
        if (!shown && typeof p.getYaw === 'function') {
          const d = Math.round(((p.getYaw() % 360) + 360) % 360);
          angleLabel.textContent = `${d}°`;
          shown = true;
        }
      });
    }, 200);
  }

  function renderQuickMuscleChips() {
    const container = document.getElementById('quickMuscles');
    container.innerHTML = '';
    Object.values(window.MUSCLES_DATA).forEach(m => {
      const btn = document.createElement('button');
      btn.className = 'muscle-chip';
      btn.dataset.muscle = m.id;
      btn.textContent = m.name.split(' (')[0];
      btn.addEventListener('click', () => {
        if (m.view !== state.currentView) {
          switchBodyView(m.view);
        }
        selectMuscle(m.id, true);
      });
      container.appendChild(btn);
    });
  }

  function renderEquipmentBar() {
    const bar = document.getElementById('equipmentBar');
    bar.innerHTML = '<span class="equip-label">Инвентарь:</span>';
    window.EQUIPMENT_TYPES.forEach(eq => {
      const btn = document.createElement('button');
      btn.className = 'equip-btn' + (eq.id === state.selectedEquip ? ' active' : '');
      btn.dataset.equip = eq.id;
      btn.innerHTML = `<span>${eq.icon}</span><span>${eq.label}</span>`;
      btn.addEventListener('click', () => {
        state.selectedEquip = eq.id;
        document.querySelectorAll('.equip-btn').forEach(b => {
          b.classList.toggle('active', b.dataset.equip === eq.id);
        });
        renderExercises();
      });
      bar.appendChild(btn);
    });
  }

  let lastHoveredMuscleId = null;

function bindAnatomyMapEvents() {
    const hoverInd = document.getElementById('hoverIndicator');
    const zones = document.querySelectorAll('.muscle-zone');

    function setHover(mouseMuscleId) {
      // Игнорируем мгновенные перескоки между соседними зонами одной и той же мышцы (баг границ SVG)
      if (mouseMuscleId === lastHoveredMuscleId) return;
      lastHoveredMuscleId = mouseMuscleId;

      const activeData = window.MUSCLES_DATA[state.selectedMuscle];
      document.querySelectorAll('.muscle-zone').forEach(z => {
        z.classList.toggle('hovered', z.dataset.muscle === mouseMuscleId);
      });
      if (mouseMuscleId && window.MUSCLES_DATA[mouseMuscleId]) {
        hoverInd.textContent = 'Наведено: ' + window.MUSCLES_DATA[mouseMuscleId].name;
      } else {
        hoverInd.textContent = 'Выбрано: ' + (activeData ? activeData.name : '');
      }
    }

    zones.forEach(zone => {
      const mId = zone.dataset.muscle;
      const mData = window.MUSCLES_DATA[mId];

      zone.addEventListener('mouseenter', () => setHover(mId));

      zone.addEventListener('mouseleave', () => {
        // Не сбрасываем подсветку сразу, если мышь перешла в соседнюю зону той же мышцы
        const related = window.MUSCLES_DATA[mId];
        setHover(null);
      });

      zone.addEventListener('click', () => {
        lastHoveredMuscleId = null; // сбросить кэш, чтобы активное состояние перерисовалось корректно
        selectMuscle(mId, true);
      });
    });
  }

  function bindViewTabs() {
    document.querySelectorAll('.view-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        switchBodyView(tab.dataset.view);
      });
    });
  }

  function switchBodyView(view) {
    state.currentView = view;
    document.querySelectorAll('.view-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.view === view);
    });
    document.getElementById('svgFront').classList.toggle('hidden', view !== 'front');
    document.getElementById('svgBack').classList.toggle('hidden', view !== 'back');
  }

  function selectMuscle(muscleId, scrollMobile) {
    if (!window.MUSCLES_DATA[muscleId]) return;
    state.selectedMuscle = muscleId;
    state.searchQuery = '';
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';

    // Подсветка SVG-зон
    document.querySelectorAll('.muscle-zone').forEach(z => {
      z.classList.toggle('active', z.dataset.muscle === muscleId);
    });

    // Подсветка чипсов
    document.querySelectorAll('.muscle-chip').forEach(c => {
      c.classList.toggle('active', c.dataset.muscle === muscleId);
    });

    const m = window.MUSCLES_DATA[muscleId];
    document.getElementById('hoverIndicator').textContent = 'Выбрано: ' + m.name;

    renderMuscleHero(m);
    renderExercises();

    if (scrollMobile && window.innerWidth < 1080) {
      document.getElementById('muscleHero').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function renderMuscleHero(m) {
    document.getElementById('heroTitle').textContent = m.name;
    document.getElementById('heroLatin').textContent = m.latin;
    document.getElementById('heroDesc').textContent = m.desc;
    document.getElementById('statCount').textContent = m.exercises.length;
    document.getElementById('statRecovery').textContent = m.recovery;
  }

  function bindSearch() {
    const input = document.getElementById('searchInput');
    input.addEventListener('input', e => {
      state.searchQuery = e.target.value.trim().toLowerCase();
      renderExercises();
    });
  }

  function renderExercises() {
    window.VideoAnimator.clearAll();
    const grid = document.getElementById('exercisesGrid');
    grid.innerHTML = '';

    let list = [];
    if (state.searchQuery.length > 1) {
      // Глобальный поиск по всем мышцам
      Object.values(window.MUSCLES_DATA).forEach(m => {
        m.exercises.forEach(ex => {
          const hay = (ex.title + ' ' + m.name + ' ' + ex.steps.join(' ')).toLowerCase();
          if (hay.includes(state.searchQuery)) {
            list.push({ ...ex, muscleName: m.name });
          }
        });
      });
    } else {
      const m = window.MUSCLES_DATA[state.selectedMuscle];
      list = m.exercises.map(ex => ({ ...ex, muscleName: m.name }));
    }

    if (state.selectedEquip !== 'all') {
      list = list.filter(ex => ex.equipment === state.selectedEquip);
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>По выбранному фильтру упражнений не найдено</h3>
          <p style="margin-top:8px;">Попробуйте переключить фильтр инвентаря на «Все снаряды» или очистить строку поиска.</p>
        </div>
      `;
      return;
    }

    list.forEach(ex => {
      const card = document.createElement('article');
      card.className = 'exercise-card';

      const eqInfo = EQUIP_MAP[ex.equipment] || { icon: '💪', label: ex.equipment };
      const diffClass = ex.difficulty === 'easy' ? 'diff-easy' : ex.difficulty === 'hard' ? 'diff-hard' : 'diff-med';

      const rutubeUrl = `https://rutube.ru/search/?query=${encodeURIComponent(ex.query)}`;
      const vkVideoUrl = `https://vkvideo.ru/?q=${encodeURIComponent(ex.query)}`;
      const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(ex.query)}`;

      card.innerHTML = `
        <div class="video-stage">
          <canvas></canvas>
          <div class="video-overlay-top">
            <span class="equip-tag">${eqInfo.icon} ${eqInfo.label}</span>
            <span class="diff-tag ${diffClass}">${ex.diffLabel}</span>
          </div>
          <div class="video-controls">
            <span class="phase-pill">Загрузка биомеханики...</span>
            <div class="ctrl-btns">
              <button class="ctrl-btn btn-speed" title="Замедленный повтор 0.5x">1x</button>
              <button class="ctrl-btn btn-play" title="Пауза / Старт">❚❚</button>
            </div>
          </div>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <h3 class="card-title">${ex.title}</h3>
            <span class="sets-reps">${ex.sets}</span>
          </div>
          <ul class="steps-list">
            ${ex.steps.map(s => `<li>${s}</li>`).join('')}
          </ul>
          <div class="tip-box">
            <strong>Частая ошибка:</strong> ${ex.mistake}
          </div>
          <div class="video-links-row">
            <a class="vid-link vid-rutube" href="${rutubeUrl}" target="_blank" rel="noopener noreferrer">▶ Rutube (без VPN)</a>
            <a class="vid-link vid-rutube" href="${vkVideoUrl}" target="_blank" rel="noopener noreferrer">▶ VK Видео</a>
            <a class="vid-link vid-yt" href="${ytUrl}" target="_blank" rel="noopener noreferrer">▶ YouTube</a>
          </div>
        </div>
      `;

      grid.appendChild(card);

      const canvas = card.querySelector('canvas');
      const phaseEl = card.querySelector('.phase-pill');
      const ctrl = window.VideoAnimator.mount(canvas, ex.animType, ex.targetHighlight, phaseEl);

      const btnPlay = card.querySelector('.btn-play');
      btnPlay.addEventListener('click', () => {
        const playing = ctrl.togglePlay();
        btnPlay.textContent = playing ? '❚❚' : '▶';
      });

      const btnSpeed = card.querySelector('.btn-speed');
      btnSpeed.addEventListener('click', () => {
        const spd = ctrl.toggleSpeed();
        btnSpeed.textContent = spd === 1.0 ? '1x' : '0.5x';
      });
    });
  }

  function bindModals() {
    const deployBtn = document.getElementById('openDeployModal');
    const deployModal = document.getElementById('deployModal');
    const closeDeploy = document.getElementById('closeDeployModal');

    if (deployBtn && deployModal) {
      deployBtn.addEventListener('click', () => deployModal.classList.add('open'));
      closeDeploy.addEventListener('click', () => deployModal.classList.remove('open'));
      deployModal.addEventListener('click', e => {
        if (e.target === deployModal) deployModal.classList.remove('open');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
