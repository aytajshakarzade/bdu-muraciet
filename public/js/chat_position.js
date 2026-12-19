/**
 * BDU Müraciət Sistemi — çatbot pəncərəsinin yerləşdirilməsi
 * ------------------------------------------------------------------
 *   • Pəncərəni başlıqdan tutub ekranın istənilən yerinə sürükləmək
 *   • Launcher (robot düyməsi) də sürüklənə bilər
 *   • Sağ aşağı küncdən ölçünü dəyişmək (böyütmək / kiçiltmək)
 *   • Tam ekran rejimi
 *   • Seçimlər localStorage-da saxlanılır, ekran ölçüsü dəyişdikdə
 *     pəncərə görünən sahəyə sığdırılır.
 *
 * Modul yalnız DOM ilə işləyir; çatbotun məntiqinə (sual/cavab) toxunmur.
 */

const STORAGE_KEY = 'bdu_chat_window_v1';
const LAUNCHER_KEY = 'bdu_chat_launcher_v1';
const MIN_W = 300;
const MIN_H = 360;
const EDGE = 8;

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* brauzer yaddaşı əlçatan deyilsə keç */
  }
}

export function initChatWindow({ panel, launcher, header, dragHandle, resizeHandle, fullscreenBtn, onEscape }) {
  if (!panel) return null;

  const state = {
    floating: false,
    fullscreen: false,
    x: 0,
    y: 0,
    w: 380,
    h: 600,
    dragging: false,
    resizing: false
  };

  const viewport = () => ({
    w: window.innerWidth || document.documentElement.clientWidth || 1024,
    h: window.innerHeight || document.documentElement.clientHeight || 768
  });

  function applyFloatingStyles() {
    if (!state.floating) {
      panel.classList.remove('is-floating');
      panel.style.removeProperty('--chat-left');
      panel.style.removeProperty('--chat-top');
      panel.style.removeProperty('--chat-w');
      panel.style.removeProperty('--chat-h');
      return;
    }
    panel.classList.add('is-floating');
    panel.style.setProperty('--chat-left', `${state.x}px`);
    panel.style.setProperty('--chat-top', `${state.y}px`);
    panel.style.setProperty('--chat-w', `${state.w}px`);
    panel.style.setProperty('--chat-h', `${state.h}px`);
  }

  function setFullscreen(on) {
    state.fullscreen = Boolean(on);
    panel.classList.toggle('is-fullscreen', state.fullscreen);
    panel.classList.remove('is-floating');
    if (state.fullscreen) {
      panel.style.removeProperty('--chat-left');
      panel.style.removeProperty('--chat-top');
      panel.style.removeProperty('--chat-w');
      panel.style.removeProperty('--chat-h');
    } else if (state.floating) {
      applyFloatingStyles();
    }
    if (fullscreenBtn) {
      fullscreenBtn.classList.toggle('is-active', state.fullscreen);
      fullscreenBtn.setAttribute('aria-pressed', String(state.fullscreen));
      const icon = fullscreenBtn.querySelector('i');
      if (icon) {
        icon.classList.toggle('fa-expand', !state.fullscreen);
        icon.classList.toggle('fa-compress', state.fullscreen);
      }
    }
    if (state.fullscreen && header) header.classList.remove('is-dragging');
  }

  function clampState() {
    const vp = viewport();
    state.w = clamp(state.w, Math.min(MIN_W, vp.w - EDGE * 2), vp.w - EDGE * 2);
    state.h = clamp(state.h, Math.min(MIN_H, vp.h - EDGE * 2), vp.h - EDGE * 2);
    state.x = clamp(state.x, EDGE, vp.w - state.w - EDGE);
    state.y = clamp(state.y, EDGE, vp.h - state.h - EDGE);
  }

  function persist() {
    writeJson(STORAGE_KEY, {
      floating: state.floating,
      x: state.x,
      y: state.y,
      w: state.w,
      h: state.h
    });
  }

  /* ---------- Launcher mövqeyi ---------- */
  const launcherState = { x: null, y: null };

  function applyLauncher() {
    if (!launcher) return;
    if (launcherState.x === null || launcherState.y === null) {
      launcher.style.removeProperty('left');
      launcher.style.removeProperty('top');
      launcher.style.removeProperty('right');
      launcher.style.removeProperty('bottom');
      launcher.style.removeProperty('position');
      return;
    }
    const vp = viewport();
    const size = launcher.offsetWidth || 58;
    launcherState.x = clamp(launcherState.x, EDGE, vp.w - size - EDGE);
    launcherState.y = clamp(launcherState.y, EDGE, vp.h - size - EDGE);
    launcher.style.position = 'fixed';
    launcher.style.left = `${launcherState.x}px`;
    launcher.style.top = `${launcherState.y}px`;
    launcher.style.right = 'auto';
    launcher.style.bottom = 'auto';
  }

  /* ---------- Sürükləmə köməkçisi ---------- */
  function startPointerDrag(ev, handlers) {
    const pointerId = ev.pointerId;
    const startX = ev.clientX;
    const startY = ev.clientY;
    let started = false;

    const onMove = (e) => {
      if (pointerId !== undefined && e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!started && Math.abs(dx) + Math.abs(dy) < 4) return;
      started = true;
      handlers.move(dx, dy, e);
    };
    const onUp = (e) => {
      if (pointerId !== undefined && e.pointerId !== pointerId) return;
      cleanup();
      handlers.end(started, e);
    };
    const cleanup = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      try {
        if (ev.target && ev.target.releasePointerCapture && pointerId !== undefined) {
          ev.target.releasePointerCapture(pointerId);
        }
      } catch { /* keç */ }
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    try {
      if (ev.target && ev.target.setPointerCapture && pointerId !== undefined) {
        ev.target.setPointerCapture(pointerId);
      }
    } catch { /* keç */ }
  }

  /* ---------- Pəncərəni başlıqdan sürükləmək ---------- */
  function beginPanelDrag(ev, force = false) {
    if (state.fullscreen) return;
    if (ev.button !== undefined && ev.button !== 0) return;
    if (!force && ev.target.closest('button, a, input, textarea, select')) return;
    ev.preventDefault();

    const rect = panel.getBoundingClientRect();
    const vp = viewport();
    const wasFloating = state.floating;
    const offsetX = ev.clientX - rect.left;
    const offsetY = ev.clientY - rect.top;
    let startW = rect.width;
    let startH = rect.height;

    state.dragging = true;
    panel.classList.add('is-dragging');

    if (!wasFloating) {
      // Docked halda: ilk dəfə sürüklənəndə float rejiminə keç
      state.floating = true;
      state.x = rect.left;
      state.y = rect.top;
      state.w = Math.min(rect.width, vp.w - EDGE * 2);
      state.h = Math.min(rect.height, vp.h - EDGE * 2);
      startW = state.w;
      startH = state.h;
      panel.classList.add('is-floating');
      applyFloatingStyles();
    }

    startPointerDrag(ev, {
      move(dx, dy) {
        const v = viewport();
        state.x = clamp(rect.left + dx, EDGE, v.w - state.w - EDGE);
        state.y = clamp(rect.top + dy, EDGE, v.h - state.h - EDGE);
        applyFloatingStyles();
      },
      end(started) {
        state.dragging = false;
        panel.classList.remove('is-dragging');
        if (started) {
          clampState();
          applyFloatingStyles();
          persist();
        }
      }
    });
    void offsetX;
    void offsetY;
    void startW;
    void startH;
  }

  /* ---------- Ölçünü dəyişmək ---------- */
  function beginResize(ev) {
    if (state.fullscreen) return;
    if (ev.button !== undefined && ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();

    const rect = panel.getBoundingClientRect();
    const vp = viewport();

    if (!state.floating) {
      state.floating = true;
      state.x = rect.left;
      state.y = rect.top;
      state.w = rect.width;
      state.h = rect.height;
      panel.classList.add('is-floating');
      applyFloatingStyles();
    }

    const startX = ev.clientX;
    const startY = ev.clientY;
    const startW = rect.width;
    const startH = rect.height;
    const startLeft = rect.left;
    const startTop = rect.top;

    state.resizing = true;
    panel.classList.add('is-resizing');

    startPointerDrag(ev, {
      move(dx, dy) {
        const v = viewport();
        const maxW = Math.max(MIN_W, v.w - startLeft - EDGE);
        const maxH = Math.max(MIN_H, v.h - startTop - EDGE);
        state.w = clamp(startW + dx, Math.min(MIN_W, v.w - EDGE * 2), maxW);
        state.h = clamp(startH + dy, Math.min(MIN_H, v.h - EDGE * 2), maxH);
        state.x = clamp(startLeft, EDGE, Math.max(EDGE, v.w - state.w - EDGE));
        state.y = clamp(startTop, EDGE, Math.max(EDGE, v.h - state.h - EDGE));
        void startX;
        void startY;
        applyFloatingStyles();
      },
      end(started) {
        state.resizing = false;
        panel.classList.remove('is-resizing');
        if (started) {
          clampState();
          applyFloatingStyles();
          persist();
        }
      }
    });
  }

  /* ---------- Launcher sürükləməsi ---------- */
  let launcherMoved = false;

  if (launcher) {
    launcher.addEventListener('pointerdown', (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      const rect = launcher.getBoundingClientRect();
      launcherMoved = false;

      startPointerDrag(ev, {
        move(dx, dy) {
          launcherMoved = true;
          launcherState.x = rect.left + dx;
          launcherState.y = rect.top + dy;
          launcher.classList.add('is-dragged');
          applyLauncher();
        },
        end(started) {
          launcher.classList.remove('is-dragged');
          if (started || launcherMoved) {
            applyLauncher();
            if (launcherState.x !== null) {
              writeJson(LAUNCHER_KEY, { x: launcherState.x, y: launcherState.y });
            }
          }
        }
      });
    });

    // Sürükləmə olmadan klik adi işləməlidir — çox kiçik hərəkətleri də klik say
    launcher.addEventListener('click', (ev) => {
      if (launcherMoved) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        launcherMoved = false;
      }
    }, true);
  }

  /* ---------- Başlıq: hadisələr ---------- */
  if (header) {
    header.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button, a, input, textarea, select')) return;
      beginPanelDrag(ev);
    });
  }
  if (dragHandle) {
    dragHandle.addEventListener('pointerdown', (ev) => {
      beginPanelDrag(ev, true);
    });
  }
  if (resizeHandle) {
    resizeHandle.addEventListener('pointerdown', (ev) => {
      beginResize(ev);
    });
  }
  if (fullscreenBtn) {
    fullscreenBtn.addEventListener('click', () => setFullscreen(!state.fullscreen));
  }

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    if (state.fullscreen) {
      setFullscreen(false);
      if (typeof onEscape === 'function') onEscape(true);
    }
  });

  window.addEventListener('resize', () => {
    if (state.floating) {
      clampState();
      applyFloatingStyles();
    }
    if (launcherState.x !== null) applyLauncher();
  });

  /* ---------- Bərpa (localStorage) ---------- */
  const saved = readJson(STORAGE_KEY);
  if (saved) {
    state.w = Number(saved.w) || 380;
    state.h = Number(saved.h) || 600;
    state.x = Number(saved.x) || 0;
    state.y = Number(saved.y) || 0;
    state.floating = Boolean(saved.floating);
    if (state.floating) {
      clampState();
      applyFloatingStyles();
    }
  }
  const savedLauncher = readJson(LAUNCHER_KEY);
  if (savedLauncher && typeof savedLauncher.x === 'number' && typeof savedLauncher.y === 'number') {
    launcherState.x = savedLauncher.x;
    launcherState.y = savedLauncher.y;
    applyLauncher();
  }

  return {
    isFullscreen: () => state.fullscreen,
    exitFullscreen: () => setFullscreen(false),
    isFloating: () => state.floating,
    reset() {
      state.fullscreen = false;
      state.floating = false;
      panel.classList.remove('is-fullscreen');
      applyFloatingStyles();
      setFullscreen(false);
      persist();
    }
  };
}
