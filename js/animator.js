// Встроенный биомеханический видеоплеер (Canvas 60 FPS, работает офлайн и без VPN)
// Добавлено: орбитальный поворот фигуры — можно покрутить упражнение и рассмотреть со всех сторон.
(function () {
  const players = new Map();

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpPt(p1, p2, t) {
    return { x: lerp(p1.x, p2.x, t), y: lerp(p1.y, p2.y, t) };
  }

  // Плавная кривая сокращения/растяжения (пауза в пике + подконтрольный негатив)
  function getCycleT(timeSec, speed) {
    const period = 3.2 / speed;
    const raw = (timeSec % period) / period; // 0..1
    // 0..0.42 концентрическая фаза (выдох), 0.42..0.52 пик, 0.52..0.95 негатив (вдох), 0.95..1.0 пауза
    if (raw < 0.42) {
      const u = raw / 0.42;
      return { t: 0.5 - 0.5 * Math.cos(Math.PI * u), phase: 'Усилие (Выдох) ▲' };
    } else if (raw < 0.52) {
      return { t: 1.0, phase: 'Пиковое сокращение ●' };
    } else if (raw < 0.94) {
      const u = (raw - 0.52) / 0.42;
      return { t: 0.5 + 0.5 * Math.cos(Math.PI * u), phase: 'Негативная фаза (Вдох) ▼' };
    }
    return { t: 0.0, phase: 'Растяжение ●' };
  }

  // Библиотека ключевых кадров биомеханики (координаты в пространстве 400x240, пол y=205)
  const POSES = {
    pushup: {
      floorY: 202,
      start: {
        head: { x: 295, y: 122 }, shoulder: { x: 268, y: 132 }, hip: { x: 185, y: 154 },
        knee: { x: 125, y: 174 }, ankle: { x: 75, y: 196 },
        elbow: { x: 268, y: 168 }, wrist: { x: 272, y: 200 }, prop: 'floor'
      },
      end: {
        head: { x: 292, y: 162 }, shoulder: { x: 264, y: 172 }, hip: { x: 182, y: 180 },
        knee: { x: 124, y: 188 }, ankle: { x: 75, y: 196 },
        elbow: { x: 236, y: 152 }, wrist: { x: 272, y: 200 }, prop: 'floor'
      },
      invertLabel: true
    },

    pike_pushup: {
      floorY: 202,
      start: {
        head: { x: 258, y: 148 }, shoulder: { x: 244, y: 124 }, hip: { x: 185, y: 74 },
        knee: { x: 142, y: 136 }, ankle: { x: 105, y: 198 },
        elbow: { x: 262, y: 162 }, wrist: { x: 278, y: 200 }, prop: 'floor'
      },
      end: {
        head: { x: 286, y: 188 }, shoulder: { x: 264, y: 162 }, hip: { x: 192, y: 92 },
        knee: { x: 146, y: 146 }, ankle: { x: 105, y: 198 },
        elbow: { x: 248, y: 168 }, wrist: { x: 278, y: 200 }, prop: 'floor'
      },
      invertLabel: true
    },

    bench_barbell: {
      floorY: 202,
      prop: 'bench_flat',
      equip: 'barbell_side',
      start: {
        head: { x: 132, y: 144 }, shoulder: { x: 162, y: 148 }, hip: { x: 238, y: 150 },
        knee: { x: 286, y: 148 }, ankle: { x: 296, y: 200 },
        elbow: { x: 170, y: 176 }, wrist: { x: 172, y: 132 }
      },
      end: {
        head: { x: 132, y: 144 }, shoulder: { x: 162, y: 148 }, hip: { x: 238, y: 150 },
        knee: { x: 286, y: 148 }, ankle: { x: 296, y: 200 },
        elbow: { x: 165, y: 114 }, wrist: { x: 166, y: 76 }
      }
    },

    bench_dumbbell: {
      floorY: 202,
      prop: 'bench_incline',
      equip: 'dumbbell_hand',
      start: {
        head: { x: 144, y: 112 }, shoulder: { x: 168, y: 128 }, hip: { x: 228, y: 160 },
        knee: { x: 278, y: 154 }, ankle: { x: 292, y: 200 },
        elbow: { x: 176, y: 156 }, wrist: { x: 176, y: 114 }
      },
      end: {
        head: { x: 144, y: 112 }, shoulder: { x: 168, y: 128 }, hip: { x: 228, y: 160 },
        knee: { x: 278, y: 154 }, ankle: { x: 292, y: 200 },
        elbow: { x: 172, y: 94 }, wrist: { x: 174, y: 58 }
      }
    },

    floor_press_kb: {
      floorY: 202,
      prop: 'floor',
      equip: 'kb_hand',
      start: {
        head: { x: 130, y: 188 }, shoulder: { x: 160, y: 190 }, hip: { x: 236, y: 192 },
        knee: { x: 278, y: 154 }, ankle: { x: 312, y: 200 },
        elbow: { x: 172, y: 196 }, wrist: { x: 174, y: 156 }
      },
      end: {
        head: { x: 130, y: 188 }, shoulder: { x: 160, y: 190 }, hip: { x: 236, y: 192 },
        knee: { x: 278, y: 154 }, ankle: { x: 312, y: 200 },
        elbow: { x: 164, y: 152 }, wrist: { x: 166, y: 114 }
      }
    },

    skullcrusher: {
      floorY: 202,
      prop: 'bench_flat',
      equip: 'dumbbell_hand',
      start: {
        head: { x: 132, y: 144 }, shoulder: { x: 162, y: 148 }, hip: { x: 238, y: 150 },
        knee: { x: 286, y: 148 }, ankle: { x: 296, y: 200 },
        elbow: { x: 154, y: 102 }, wrist: { x: 122, y: 134 }
      },
      end: {
        head: { x: 132, y: 144 }, shoulder: { x: 162, y: 148 }, hip: { x: 238, y: 150 },
        knee: { x: 286, y: 148 }, ankle: { x: 296, y: 200 },
        elbow: { x: 154, y: 102 }, wrist: { x: 148, y: 64 }
      }
    },

    dips: {
      floorY: 208,
      prop: 'dip_bars',
      start: {
        head: { x: 214, y: 62 }, shoulder: { x: 204, y: 86 }, hip: { x: 188, y: 138 },
        knee: { x: 182, y: 178 }, ankle: { x: 160, y: 172 },
        elbow: { x: 198, y: 108 }, wrist: { x: 202, y: 128 }
      },
      end: {
        head: { x: 222, y: 92 }, shoulder: { x: 208, y: 116 }, hip: { x: 182, y: 164 },
        knee: { x: 176, y: 196 }, ankle: { x: 154, y: 190 },
        elbow: { x: 178, y: 106 }, wrist: { x: 202, y: 128 }
      },
      invertLabel: true
    },

    lateral_raise: {
      floorY: 202,
      mode: 'front_standing',
      equip: 'dumbbell_both',
      start: { armAngle: 14 },
      end: { armAngle: 86 }
    },

    ohp_barbell: {
      floorY: 202,
      equip: 'barbell_side',
      start: {
        head: { x: 196, y: 68 }, shoulder: { x: 198, y: 92 }, hip: { x: 198, y: 142 },
        knee: { x: 200, y: 172 }, ankle: { x: 198, y: 200 },
        elbow: { x: 208, y: 118 }, wrist: { x: 208, y: 88 }
      },
      end: {
        head: { x: 200, y: 68 }, shoulder: { x: 200, y: 90 }, hip: { x: 198, y: 142 },
        knee: { x: 200, y: 172 }, ankle: { x: 198, y: 200 },
        elbow: { x: 202, y: 60 }, wrist: { x: 202, y: 30 }
      }
    },

    kb_press: {
      floorY: 202,
      equip: 'kb_hand',
      start: {
        head: { x: 198, y: 68 }, shoulder: { x: 198, y: 92 }, hip: { x: 198, y: 142 },
        knee: { x: 200, y: 172 }, ankle: { x: 198, y: 200 },
        elbow: { x: 208, y: 118 }, wrist: { x: 208, y: 92 }
      },
      end: {
        head: { x: 198, y: 68 }, shoulder: { x: 198, y: 90 }, hip: { x: 198, y: 142 },
        knee: { x: 200, y: 172 }, ankle: { x: 198, y: 200 },
        elbow: { x: 202, y: 60 }, wrist: { x: 202, y: 32 }
      }
    },

    overhead_ext_kb: {
      floorY: 202,
      equip: 'kb_hand',
      start: {
        head: { x: 200, y: 68 }, shoulder: { x: 200, y: 92 }, hip: { x: 198, y: 142 },
        knee: { x: 200, y: 172 }, ankle: { x: 198, y: 200 },
        elbow: { x: 202, y: 58 }, wrist: { x: 180, y: 84 }
      },
      end: {
        head: { x: 200, y: 68 }, shoulder: { x: 200, y: 92 }, hip: { x: 198, y: 142 },
        knee: { x: 200, y: 172 }, ankle: { x: 198, y: 200 },
        elbow: { x: 202, y: 58 }, wrist: { x: 202, y: 28 }
      }
    },

    face_pull: {
      floorY: 202,
      prop: 'cable_high',
      start: {
        head: { x: 184, y: 68 }, shoulder: { x: 184, y: 92 }, hip: { x: 180, y: 142 },
        knee: { x: 186, y: 172 }, ankle: { x: 184, y: 200 },
        elbow: { x: 222, y: 92 }, wrist: { x: 256, y: 86 }
      },
      end: {
        head: { x: 180, y: 68 }, shoulder: { x: 180, y: 92 }, hip: { x: 178, y: 142 },
        knee: { x: 186, y: 172 }, ankle: { x: 184, y: 200 },
        elbow: { x: 176, y: 88 }, wrist: { x: 194, y: 70 }
      }
    },

    cable_pushdown: {
      floorY: 202,
      prop: 'cable_high',
      start: {
        head: { x: 192, y: 68 }, shoulder: { x: 188, y: 92 }, hip: { x: 180, y: 142 },
        knee: { x: 184, y: 172 }, ankle: { x: 182, y: 200 },
        elbow: { x: 194, y: 120 }, wrist: { x: 222, y: 102 }
      },
      end: {
        head: { x: 192, y: 68 }, shoulder: { x: 188, y: 92 }, hip: { x: 180, y: 142 },
        knee: { x: 184, y: 172 }, ankle: { x: 182, y: 200 },
        elbow: { x: 194, y: 120 }, wrist: { x: 198, y: 150 }
      }
    },

    curl_dumbbell: {
      floorY: 202,
      equip: 'dumbbell_hand',
      start: {
        head: { x: 198, y: 66 }, shoulder: { x: 196, y: 90 }, hip: { x: 194, y: 142 },
        knee: { x: 196, y: 172 }, ankle: { x: 194, y: 200 },
        elbow: { x: 198, y: 122 }, wrist: { x: 204, y: 150 }
      },
      end: {
        head: { x: 198, y: 66 }, shoulder: { x: 196, y: 90 }, hip: { x: 194, y: 142 },
        knee: { x: 196, y: 172 }, ankle: { x: 194, y: 200 },
        elbow: { x: 200, y: 120 }, wrist: { x: 218, y: 94 }
      }
    },

    curl_barbell: {
      floorY: 202,
      equip: 'barbell_side',
      start: {
        head: { x: 198, y: 66 }, shoulder: { x: 196, y: 90 }, hip: { x: 194, y: 142 },
        knee: { x: 196, y: 172 }, ankle: { x: 194, y: 200 },
        elbow: { x: 198, y: 122 }, wrist: { x: 206, y: 150 }
      },
      end: {
        head: { x: 198, y: 66 }, shoulder: { x: 196, y: 90 }, hip: { x: 194, y: 142 },
        knee: { x: 196, y: 172 }, ankle: { x: 194, y: 200 },
        elbow: { x: 202, y: 120 }, wrist: { x: 220, y: 94 }
      }
    },

    curl_kb: {
      floorY: 202,
      equip: 'kb_hand',
      start: {
        head: { x: 198, y: 66 }, shoulder: { x: 196, y: 90 }, hip: { x: 194, y: 142 },
        knee: { x: 196, y: 172 }, ankle: { x: 194, y: 200 },
        elbow: { x: 198, y: 122 }, wrist: { x: 206, y: 148 }
      },
      end: {
        head: { x: 198, y: 66 }, shoulder: { x: 196, y: 90 }, hip: { x: 194, y: 142 },
        knee: { x: 196, y: 172 }, ankle: { x: 194, y: 200 },
        elbow: { x: 202, y: 120 }, wrist: { x: 218, y: 96 }
      }
    },

    pullup: {
      floorY: 212,
      prop: 'pullup_bar',
      start: {
        head: { x: 200, y: 92 }, shoulder: { x: 200, y: 112 }, hip: { x: 200, y: 160 },
        knee: { x: 200, y: 190 }, ankle: { x: 190, y: 196 },
        elbow: { x: 214, y: 74 }, wrist: { x: 206, y: 40 }
      },
      end: {
        head: { x: 200, y: 40 }, shoulder: { x: 200, y: 62 }, hip: { x: 196, y: 112 },
        knee: { x: 198, y: 146 }, ankle: { x: 184, y: 152 },
        elbow: { x: 216, y: 74 }, wrist: { x: 206, y: 40 }
      }
    },

    chinup: {
      floorY: 212,
      prop: 'pullup_bar',
      start: {
        head: { x: 200, y: 92 }, shoulder: { x: 200, y: 112 }, hip: { x: 200, y: 160 },
        knee: { x: 200, y: 190 }, ankle: { x: 190, y: 196 },
        elbow: { x: 208, y: 74 }, wrist: { x: 202, y: 40 }
      },
      end: {
        head: { x: 204, y: 38 }, shoulder: { x: 200, y: 62 }, hip: { x: 196, y: 112 },
        knee: { x: 198, y: 146 }, ankle: { x: 184, y: 152 },
        elbow: { x: 212, y: 72 }, wrist: { x: 202, y: 40 }
      }
    },

    lat_pulldown: {
      floorY: 202,
      prop: 'lat_machine',
      start: {
        head: { x: 196, y: 92 }, shoulder: { x: 196, y: 114 }, hip: { x: 194, y: 156 },
        knee: { x: 234, y: 156 }, ankle: { x: 234, y: 200 },
        elbow: { x: 206, y: 80 }, wrist: { x: 212, y: 48 }
      },
      end: {
        head: { x: 190, y: 94 }, shoulder: { x: 192, y: 116 }, hip: { x: 194, y: 156 },
        knee: { x: 234, y: 156 }, ankle: { x: 234, y: 200 },
        elbow: { x: 196, y: 132 }, wrist: { x: 206, y: 104 }
      }
    },

    row_dumbbell: {
      floorY: 202,
      prop: 'bench_flat_front',
      equip: 'dumbbell_hand',
      start: {
        head: { x: 248, y: 100 }, shoulder: { x: 224, y: 106 }, hip: { x: 166, y: 114 },
        knee: { x: 154, y: 158 }, ankle: { x: 144, y: 200 },
        elbow: { x: 224, y: 142 }, wrist: { x: 226, y: 174 }
      },
      end: {
        head: { x: 248, y: 100 }, shoulder: { x: 224, y: 104 }, hip: { x: 166, y: 114 },
        knee: { x: 154, y: 158 }, ankle: { x: 144, y: 200 },
        elbow: { x: 184, y: 94 }, wrist: { x: 192, y: 126 }
      }
    },

    row_barbell: {
      floorY: 202,
      equip: 'barbell_side',
      start: {
        head: { x: 238, y: 94 }, shoulder: { x: 216, y: 106 }, hip: { x: 166, y: 132 },
        knee: { x: 182, y: 168 }, ankle: { x: 176, y: 200 },
        elbow: { x: 216, y: 140 }, wrist: { x: 216, y: 170 }
      },
      end: {
        head: { x: 238, y: 94 }, shoulder: { x: 216, y: 104 }, hip: { x: 166, y: 132 },
        knee: { x: 182, y: 168 }, ankle: { x: 176, y: 200 },
        elbow: { x: 178, y: 104 }, wrist: { x: 186, y: 134 }
      }
    },

    row_kb: {
      floorY: 202,
      equip: 'kb_hand',
      start: {
        head: { x: 238, y: 98 }, shoulder: { x: 216, y: 108 }, hip: { x: 164, y: 130 },
        knee: { x: 182, y: 168 }, ankle: { x: 176, y: 200 },
        elbow: { x: 216, y: 144 }, wrist: { x: 216, y: 174 }
      },
      end: {
        head: { x: 238, y: 98 }, shoulder: { x: 216, y: 106 }, hip: { x: 164, y: 130 },
        knee: { x: 182, y: 168 }, ankle: { x: 176, y: 200 },
        elbow: { x: 178, y: 104 }, wrist: { x: 188, y: 134 }
      }
    },

    crunch: {
      floorY: 202,
      prop: 'floor',
      start: {
        head: { x: 124, y: 186 }, shoulder: { x: 152, y: 192 }, hip: { x: 222, y: 194 },
        knee: { x: 264, y: 152 }, ankle: { x: 298, y: 200 },
        elbow: { x: 142, y: 168 }, wrist: { x: 130, y: 182 }
      },
      end: {
        head: { x: 156, y: 146 }, shoulder: { x: 174, y: 168 }, hip: { x: 222, y: 194 },
        knee: { x: 264, y: 152 }, ankle: { x: 298, y: 200 },
        elbow: { x: 188, y: 142 }, wrist: { x: 160, y: 148 }
      }
    },

    leg_raise: {
      floorY: 212,
      prop: 'pullup_bar',
      start: {
        head: { x: 198, y: 68 }, shoulder: { x: 198, y: 88 }, hip: { x: 198, y: 136 },
        knee: { x: 200, y: 170 }, ankle: { x: 198, y: 202 },
        elbow: { x: 200, y: 64 }, wrist: { x: 200, y: 40 }
      },
      end: {
        head: { x: 196, y: 68 }, shoulder: { x: 196, y: 88 }, hip: { x: 208, y: 126 },
        knee: { x: 238, y: 98 }, ankle: { x: 262, y: 74 },
        elbow: { x: 200, y: 64 }, wrist: { x: 200, y: 40 }
      }
    },

    superman: {
      floorY: 202,
      prop: 'floor',
      start: {
        head: { x: 274, y: 192 }, shoulder: { x: 246, y: 194 }, hip: { x: 184, y: 194 },
        knee: { x: 138, y: 196 }, ankle: { x: 96, y: 196 },
        elbow: { x: 280, y: 196 }, wrist: { x: 312, y: 196 }
      },
      end: {
        head: { x: 274, y: 164 }, shoulder: { x: 244, y: 174 }, hip: { x: 184, y: 192 },
        knee: { x: 136, y: 180 }, ankle: { x: 94, y: 168 },
        elbow: { x: 280, y: 162 }, wrist: { x: 312, y: 154 }
      }
    },

    deadlift: {
      floorY: 202,
      equip: 'barbell_plates',
      start: {
        head: { x: 230, y: 98 }, shoulder: { x: 210, y: 114 }, hip: { x: 162, y: 144 },
        knee: { x: 198, y: 166 }, ankle: { x: 188, y: 200 },
        elbow: { x: 204, y: 146 }, wrist: { x: 200, y: 178 }
      },
      end: {
        head: { x: 196, y: 64 }, shoulder: { x: 194, y: 88 }, hip: { x: 192, y: 140 },
        knee: { x: 194, y: 170 }, ankle: { x: 188, y: 200 },
        elbow: { x: 196, y: 118 }, wrist: { x: 198, y: 146 }
      }
    },

    rdl: {
      floorY: 202,
      equip: 'barbell_side',
      start: {
        head: { x: 196, y: 64 }, shoulder: { x: 194, y: 88 }, hip: { x: 192, y: 140 },
        knee: { x: 194, y: 170 }, ankle: { x: 188, y: 200 },
        elbow: { x: 196, y: 118 }, wrist: { x: 198, y: 146 }
      },
      end: {
        head: { x: 240, y: 106 }, shoulder: { x: 216, y: 114 }, hip: { x: 154, y: 134 },
        knee: { x: 182, y: 168 }, ankle: { x: 188, y: 200 },
        elbow: { x: 208, y: 146 }, wrist: { x: 202, y: 174 }
      },
      invertLabel: true
    },

    kb_swing: {
      floorY: 202,
      equip: 'kb_hand',
      start: {
        head: { x: 234, y: 100 }, shoulder: { x: 212, y: 112 }, hip: { x: 158, y: 136 },
        knee: { x: 186, y: 168 }, ankle: { x: 186, y: 200 },
        elbow: { x: 192, y: 138 }, wrist: { x: 168, y: 158 }
      },
      end: {
        head: { x: 194, y: 64 }, shoulder: { x: 194, y: 88 }, hip: { x: 194, y: 140 },
        knee: { x: 194, y: 170 }, ankle: { x: 186, y: 200 },
        elbow: { x: 226, y: 92 }, wrist: { x: 258, y: 92 }
      }
    },

    hip_thrust: {
      floorY: 202,
      prop: 'bench_low_back',
      equip: 'barbell_hip',
      start: {
        head: { x: 132, y: 134 }, shoulder: { x: 152, y: 150 }, hip: { x: 208, y: 188 },
        knee: { x: 256, y: 148 }, ankle: { x: 266, y: 200 },
        elbow: { x: 176, y: 168 }, wrist: { x: 208, y: 182 }
      },
      end: {
        head: { x: 136, y: 130 }, shoulder: { x: 154, y: 148 }, hip: { x: 212, y: 148 },
        knee: { x: 264, y: 148 }, ankle: { x: 266, y: 200 },
        elbow: { x: 180, y: 154 }, wrist: { x: 212, y: 144 }
      }
    },

    squat_bw: {
      floorY: 202,
      start: {
        head: { x: 198, y: 64 }, shoulder: { x: 196, y: 88 }, hip: { x: 192, y: 140 },
        knee: { x: 196, y: 170 }, ankle: { x: 190, y: 200 },
        elbow: { x: 202, y: 116 }, wrist: { x: 212, y: 138 }
      },
      end: {
        head: { x: 212, y: 108 }, shoulder: { x: 202, y: 130 }, hip: { x: 162, y: 168 },
        knee: { x: 216, y: 166 }, ankle: { x: 190, y: 200 },
        elbow: { x: 230, y: 132 }, wrist: { x: 260, y: 128 }
      },
      invertLabel: true
    },

    squat_barbell: {
      floorY: 202,
      equip: 'barbell_back',
      start: {
        head: { x: 198, y: 64 }, shoulder: { x: 194, y: 88 }, hip: { x: 192, y: 140 },
        knee: { x: 196, y: 170 }, ankle: { x: 190, y: 200 },
        elbow: { x: 184, y: 108 }, wrist: { x: 192, y: 88 }
      },
      end: {
        head: { x: 212, y: 108 }, shoulder: { x: 200, y: 130 }, hip: { x: 160, y: 170 },
        knee: { x: 216, y: 166 }, ankle: { x: 190, y: 200 },
        elbow: { x: 188, y: 148 }, wrist: { x: 198, y: 130 }
      },
      invertLabel: true
    },

    goblet_squat: {
      floorY: 202,
      equip: 'kb_hand',
      start: {
        head: { x: 198, y: 64 }, shoulder: { x: 196, y: 88 }, hip: { x: 192, y: 140 },
        knee: { x: 196, y: 170 }, ankle: { x: 190, y: 200 },
        elbow: { x: 206, y: 116 }, wrist: { x: 212, y: 96 }
      },
      end: {
        head: { x: 206, y: 108 }, shoulder: { x: 200, y: 130 }, hip: { x: 166, y: 172 },
        knee: { x: 218, y: 166 }, ankle: { x: 190, y: 200 },
        elbow: { x: 212, y: 156 }, wrist: { x: 216, y: 136 }
      },
      invertLabel: true
    },

    lunge: {
      floorY: 202,
      equip: 'dumbbell_hand',
      hasBackLeg: true,
      start: {
        head: { x: 202, y: 64 }, shoulder: { x: 200, y: 88 }, hip: { x: 198, y: 138 },
        knee: { x: 222, y: 168 }, ankle: { x: 234, y: 200 },
        knee2: { x: 174, y: 170 }, ankle2: { x: 152, y: 200 },
        elbow: { x: 200, y: 118 }, wrist: { x: 202, y: 146 }
      },
      end: {
        head: { x: 206, y: 94 }, shoulder: { x: 202, y: 118 }, hip: { x: 198, y: 164 },
        knee: { x: 238, y: 164 }, ankle: { x: 234, y: 200 },
        knee2: { x: 168, y: 194 }, ankle2: { x: 142, y: 198 },
        elbow: { x: 202, y: 146 }, wrist: { x: 204, y: 174 }
      },
      invertLabel: true
    },

    calf_raise: {
      floorY: 202,
      prop: 'step_block',
      start: {
        head: { x: 200, y: 68 }, shoulder: { x: 200, y: 92 }, hip: { x: 200, y: 142 },
        knee: { x: 200, y: 170 }, ankle: { x: 194, y: 198 }, toe: { x: 214, y: 190 },
        elbow: { x: 202, y: 120 }, wrist: { x: 204, y: 146 }
      },
      end: {
        head: { x: 204, y: 50 }, shoulder: { x: 204, y: 74 }, hip: { x: 204, y: 124 },
        knee: { x: 204, y: 154 }, ankle: { x: 204, y: 176 }, toe: { x: 214, y: 190 },
        elbow: { x: 206, y: 104 }, wrist: { x: 208, y: 130 }
      }
    }
  };

  function drawLimb(ctx, p1, p2, width, color, glow) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    if (glow) {
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
    }
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawJoint(ctx, p, r, active) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = active ? '#fb923c' : '#94a3b8';
    ctx.fill();
    ctx.restore();
  }

  function drawProps(ctx, propName, floorY) {
    ctx.save();
    // Сетка пола
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, floorY);
    ctx.lineTo(370, floorY);
    ctx.stroke();

    ctx.strokeStyle = '#475569';
    ctx.fillStyle = '#1e293b';
    ctx.lineWidth = 4;

    if (propName === 'bench_flat') {
      ctx.fillRect(115, 156, 150, 10);
      ctx.fillRect(135, 166, 8, 36);
      ctx.fillRect(240, 166, 8, 36);
    } else if (propName === 'bench_incline') {
      ctx.beginPath();
      ctx.moveTo(126, 118);
      ctx.lineTo(222, 168);
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#334155';
      ctx.stroke();
      ctx.fillRect(216, 166, 50, 8);
      ctx.fillRect(150, 138, 7, 64);
      ctx.fillRect(245, 174, 7, 28);
    } else if (propName === 'bench_flat_front') {
      ctx.fillRect(175, 158, 100, 9);
      ctx.fillRect(190, 167, 7, 35);
      ctx.fillRect(255, 167, 7, 35);
    } else if (propName === 'bench_low_back') {
      ctx.fillRect(95, 152, 68, 50);
    } else if (propName === 'pullup_bar') {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(130, 208); ctx.lineTo(130, 38); ctx.lineTo(270, 38); ctx.lineTo(270, 208);
      ctx.stroke();
    } else if (propName === 'dip_bars') {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(165, 128); ctx.lineTo(240, 128);
      ctx.moveTo(175, 128); ctx.lineTo(175, 208);
      ctx.moveTo(230, 128); ctx.lineTo(230, 208);
      ctx.stroke();
    } else if (propName === 'lat_machine') {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(270, 202); ctx.lineTo(270, 32); ctx.lineTo(212, 32);
      ctx.stroke();
      ctx.fillRect(174, 162, 55, 8);
      ctx.fillRect(196, 170, 8, 32);
    } else if (propName === 'cable_high') {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(295, 202); ctx.lineTo(295, 48);
      ctx.stroke();
    } else if (propName === 'step_block') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(206, 190, 44, 12);
    }
    ctx.restore();
  }

  function drawEquipment(ctx, equip, pts, propName) {
    ctx.save();
    if (propName === 'cable_high') {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(295, 54);
      ctx.lineTo(pts.wrist.x, pts.wrist.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (propName === 'lat_machine') {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(212, 32);
      ctx.lineTo(pts.wrist.x, pts.wrist.y);
      ctx.stroke();
    }

    if (equip === 'dumbbell_hand') {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(pts.wrist.x - 10, pts.wrist.y - 4, 20, 8);
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(pts.wrist.x - 12, pts.wrist.y - 8, 5, 16);
      ctx.fillRect(pts.wrist.x + 7, pts.wrist.y - 8, 5, 16);
    } else if (equip === 'barbell_side' || equip === 'barbell_plates') {
      const r = equip === 'barbell_plates' ? 22 : 16;
      ctx.beginPath();
      ctx.arc(pts.wrist.x, pts.wrist.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#06b6d4';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pts.wrist.x, pts.wrist.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
    } else if (equip === 'barbell_back') {
      ctx.beginPath();
      ctx.arc(pts.shoulder.x - 4, pts.shoulder.y - 2, 18, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#06b6d4';
      ctx.stroke();
    } else if (equip === 'barbell_hip') {
      ctx.beginPath();
      ctx.arc(pts.hip.x, pts.hip.y - 6, 17, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#06b6d4';
      ctx.stroke();
    } else if (equip === 'kb_hand') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pts.wrist.x, pts.wrist.y + 4, 6, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pts.wrist.x, pts.wrist.y + 13, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#f97316';
      ctx.fill();
    }
    ctx.restore();
  }

  function renderFrontStanding(ctx, pose, t, highlight) {
    drawProps(ctx, 'floor', pose.floorY);
    const deg = lerp(pose.start.armAngle, pose.end.armAngle, t);
    const rad = (deg * Math.PI) / 180;
    const cx = 200;
    // Ноги
    drawLimb(ctx, { x: cx - 14, y: 138 }, { x: cx - 18, y: 200 }, 11, '#475569', false);
    drawLimb(ctx, { x: cx + 14, y: 138 }, { x: cx + 18, y: 200 }, 11, '#475569', false);
    // Торс
    drawLimb(ctx, { x: cx, y: 88 }, { x: cx, y: 138 }, 24, '#64748b', false);
    // Голова
    ctx.beginPath();
    ctx.arc(cx, 62, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();

    // Плечи (светятся красным)
    const shL = { x: cx - 22, y: 88 };
    const shR = { x: cx + 22, y: 88 };
    const armLen = 54;
    const wrL = { x: shL.x - Math.sin(rad) * armLen, y: shL.y + Math.cos(rad) * armLen };
    const wrR = { x: shR.x + Math.sin(rad) * armLen, y: shR.y + Math.cos(rad) * armLen };

    drawLimb(ctx, shL, wrL, 9, '#cbd5e1', false);
    drawLimb(ctx, shR, wrR, 9, '#cbd5e1', false);

    // Подсветка дельт
    const glowAlpha = 0.55 + 0.45 * t;
    ctx.save();
    ctx.fillStyle = `rgba(239, 68, 68, ${glowAlpha})`;
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.arc(shL.x, shL.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(shR.x, shR.y, 10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Гантели
    [wrL, wrR].forEach(w => {
      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(w.x - 9, w.y - 4, 18, 8);
    });
  }

  function renderFrame(player, nowMs) {
    const { canvas, ctx, animType, targetHighlight, phaseEl } = player;
    if (!player.playing) return;

    const dt = (nowMs - player.lastMs) / 1000;
    player.lastMs = nowMs;
    player.elapsed += dt;

    const pose = POSES[animType] || POSES.pushup;
    const cyc = getCycleT(player.elapsed, player.speed);
    const t = cyc.t;

    if (phaseEl) {
      let lbl = cyc.phase;
      if (pose.invertLabel) {
        if (lbl.includes('Усилие')) lbl = 'Опускание (Вдох) ▼';
        else if (lbl.includes('Пиковое')) lbl = 'Нижняя точка (Растяжение) ●';
        else if (lbl.includes('Негативная')) lbl = 'Подъём / Жим (Выдох) ▲';
        else lbl = 'Исходная точка ●';
      }
      phaseEl.textContent = lbl;
    }

    // Плавное движение угла обзора (орбита вокруг фигуры)
    player.yaw = lerp(player.yaw, player.targetYaw, 0.18);
    const rad = (player.yaw * Math.PI) / 180;
    const sx = Math.cos(rad); // горизонтальное сжатие имитирует поворот фигуры в 3D вокруг вертикальной оси

    ctx.clearRect(0, 0, 400, 240);

    // Тень на полу под фигурой — сужается и затихает при повороте «на край»
    ctx.save();
    const shadowW = 150 * Math.abs(sx);
    const shadowA = 0.4 * Math.abs(sx);
    if (shadowA > 0.02) {
      ctx.fillStyle = `rgba(0, 0, 0, ${shadowA})`;
      ctx.beginPath();
      ctx.ellipse(200, pose.floorY + 6, shadowW, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Камера орбитирует вокруг центра сцены (200, 120):
    // масштаб по X = cos(yaw) даёт эффект поворота фигуры в 3D —
    // упражнение можно рассмотреть спереди, сзади и под любым углом.
    ctx.save();
    ctx.translate(200, 120);
    ctx.scale(sx, 1);
    ctx.translate(-200, -120);

    if (pose.mode === 'front_standing') {
      renderFrontStanding(ctx, pose, t, targetHighlight);
      ctx.restore();
      return;
    }

    drawProps(ctx, pose.prop, pose.floorY);

    const keys = ['head', 'shoulder', 'hip', 'knee', 'ankle', 'elbow', 'wrist'];
    const pts = {};
    keys.forEach(k => {
      pts[k] = lerpPt(pose.start[k], pose.end[k], t);
    });

    if (pose.hasBackLeg) {
      const k2 = lerpPt(pose.start.knee2, pose.end.knee2, t);
      const a2 = lerpPt(pose.start.ankle2, pose.end.ankle2, t);
      drawLimb(ctx, pts.hip, k2, 10, '#334155', false);
      drawLimb(ctx, k2, a2, 9, '#334155', false);
    }

    // Определение активных мышц для красного свечения
    const glowTorso = ['chest', 'back', 'abs', 'lower_back'].includes(targetHighlight);
    const glowThigh = ['quads', 'hamstrings', 'glutes'].includes(targetHighlight);
    const glowCalf = targetHighlight === 'calves';
    const glowUpperArm = ['biceps', 'triceps', 'shoulders'].includes(targetHighlight);
    const glowForearm = targetHighlight === 'forearms';

    // Бедро и голень
    drawLimb(ctx, pts.hip, pts.knee, 13, glowThigh ? '#ef4444' : '#64748b', glowThigh);
    drawLimb(ctx, pts.knee, pts.ankle, 10, glowCalf ? '#ef4444' : '#94a3b8', glowCalf);
    if (pose.start.toe) {
      const toe = lerpPt(pose.start.toe, pose.end.toe, t);
      drawLimb(ctx, pts.ankle, toe, 8, '#cbd5e1', false);
    }

    // Ягодичный акцент
    if (targetHighlight === 'glutes') {
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 15;
      ctx.beginPath();
      ctx.arc(pts.hip.x - 3, pts.hip.y + 2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Торс
    drawLimb(ctx, pts.shoulder, pts.hip, 16, glowTorso ? '#ef4444' : '#64748b', glowTorso);

    // Голова
    ctx.save();
    ctx.beginPath();
    ctx.arc(pts.head.x, pts.head.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.restore();

    // Плечо и предплечье
    drawLimb(ctx, pts.shoulder, pts.elbow, 10, glowUpperArm ? '#ef4444' : '#cbd5e1', glowUpperArm);
    drawLimb(ctx, pts.elbow, pts.wrist, 8.5, glowForearm ? '#ef4444' : '#e2e8f0', glowForearm);

    if (targetHighlight === 'shoulders') {
      ctx.save();
      ctx.fillStyle = '#ef4444';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(pts.shoulder.x, pts.shoulder.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Суставы
    drawJoint(ctx, pts.shoulder, 4, glowUpperArm || glowTorso);
    drawJoint(ctx, pts.elbow, 3.5, glowUpperArm || glowForearm);
    drawJoint(ctx, pts.hip, 4.5, glowThigh || glowTorso);
    drawJoint(ctx, pts.knee, 4, glowThigh || glowCalf);

    // Снаряд
    drawEquipment(ctx, pose.equip, pts, pose.prop);

    ctx.restore(); // закрыть камеру орбиты

    // Вектор целевого усилия (текст вне камеры — не искажается поворотом)
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '600 10px Inter, sans-serif';
    ctx.fillText('● Красным светится целевая мышца', 12, 232);
    ctx.restore();
  }

  let rafRunning = false;
  function tick(now) {
    players.forEach(p => renderFrame(p, now));
    if (players.size > 0) {
      requestAnimationFrame(tick);
    } else {
      rafRunning = false;
    }
  }

  window.VideoAnimator = {
    clearAll() {
      players.clear();
    },
    forEachPlayer(fn) {
      let i = 0;
      players.forEach(p => fn(p, i++));
    },
    orbitAllTo(deg) {
      players.forEach(p => {
        p.targetYaw = deg;
        p.yaw = deg;
      });
    },
    mount(canvas, animType, targetHighlight, phaseEl) {
      canvas.width = 400;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      const id = Math.random().toString(36).slice(2);
      const player = {
        id,
        canvas,
        ctx,
        animType,
        targetHighlight,
        phaseEl,
        playing: true,
        speed: 1.0,
        elapsed: Math.random() * 1.2,
        lastMs: performance.now(),
        yaw: 0,
        targetYaw: 0,
        dragging: false,
        startX: 0,
        startYaw: 0
      };
      players.set(id, player);
      if (!rafRunning) {
        rafRunning = true;
        requestAnimationFrame(tick);
      }

      // Оверлеи над канвасом имеют pointer-events: none, поэтому события мыши доходят до канваса.
      // Тянуть мышью по рисунку — orbit-вращение этой фигуры.
      canvas.style.cursor = 'grab';
      canvas.style.touchAction = 'none';
      const onPointerDown = e => {
        if (e.button !== 0 && e.pointerType !== 'touch') return;
        player.dragging = true;
        player.startX = e.clientX;
        player.startYaw = player.targetYaw;
        canvas.style.cursor = 'grabbing';
      };
      const onPointerMove = ev => {
        if (!player.dragging) return;
        const dx = ev.clientX - player.startX;
        player.targetYaw = player.startYaw + dx * 0.5;
      };
      const onPointerUp = () => {
        player.dragging = false;
        canvas.style.cursor = 'grab';
      };
      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);

      return {
        togglePlay() {
          player.playing = !player.playing;
          player.lastMs = performance.now();
          return player.playing;
        },
        toggleSpeed() {
          player.speed = player.speed === 1.0 ? 0.45 : 1.0;
          return player.speed;
        },
        orbitTo(deg) {
          player.targetYaw = deg;
          player.yaw = deg;
          return player.yaw;
        },
        getYaw() {
          return player.yaw;
        }
      };
    }
  };
})();
