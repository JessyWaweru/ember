// Generates a ready-to-paste iOS Scriptable widget script wired to the user's personal /api/widget feed.
// One script powers all Ember widgets via the iOS Widget Parameter:
//   "calories"              -> Calories for the day & meals eaten today
//   "train"                 -> Training rank & today's workouts
//   "habits"                -> Habits % completed today (ring + checklist)
//   "habits30"              -> 30-day circles (GRIT style); optional "habits30:<name>" for one habit
//   (empty) or "all"        -> All-in-one dashboard

export const EMBER_WEB_URL = 'https://bryanjessy-ember.expo.app';

export function widgetFeedUrl(token: string, origin = EMBER_WEB_URL): string {
  return `${origin.replace(/\/$/, '')}/api/widget?token=${encodeURIComponent(token)}`;
}

export function buildScriptableScript(token: string, origin = EMBER_WEB_URL): string {
  const feedUrl = widgetFeedUrl(token, origin);
  const appUrl = origin.replace(/\/$/, '');

  return `// Ember Widgets for iPhone (Scriptable)
// Set Widget Parameter in iOS Home Screen widget settings:
//   "calories"        -> Calories left/over & what you've eaten today
//   "train"           -> Training rank & today's workouts
//   "habits"          -> Today's habits % ring & checklist
//   "habits30"        -> Full-month calendar with filling rings (solid purple at 100%)
//   "habits30:Cardio" -> Full-month calendar for one specific habit
//   (blank) or "all"  -> All-in-one dashboard

const FEED_URL = ${JSON.stringify(feedUrl)};
const APP_URL = ${JSON.stringify(appUrl)};
const OVER_GRACE = 200;

const C = {
  bg: '#0B0B0D',
  card: '#16161A',
  track: '#27272E',
  text: '#F5F5F7',
  dim: '#9A9AA3',
  faint: '#5E5E66',
  accent: '#FF6B2C',
  protein: '#F25F5C',
  carbs: '#F2B33D',
  fat: '#4D9DE0',
  burn: '#22C55E',
  habit: '#A78BFA',
  danger: '#EF4444',
};

const MEAL_ICON = { breakfast: '🌅', lunch: '☀️', dinner: '🌙', snack: '🍎' };

const fm = FileManager.local();
const cachePath = fm.joinPath(fm.cacheDirectory(), 'ember-widget-cache.json');

async function loadSnapshot() {
  try {
    const req = new Request(FEED_URL);
    req.timeoutInterval = 10;
    const data = await req.loadJSON();
    if (data && data.today) {
      fm.writeString(cachePath, JSON.stringify(data));
      return { data, offline: false };
    }
  } catch (_) {}
  if (fm.fileExists(cachePath)) {
    try {
      return { data: JSON.parse(fm.readString(cachePath)), offline: true };
    } catch (_) {}
  }
  return { data: null, offline: true };
}

function activeBundle(data) {
  if (data.dayEndsAt && Date.now() >= new Date(data.dayEndsAt).getTime() && data.tomorrow) {
    return data.tomorrow;
  }
  return data.today;
}

function makeBg(topHex) {
  const g = new LinearGradient();
  g.locations = [0, 1];
  g.colors = [new Color(topHex), new Color(C.bg)];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(0.8, 1);
  return g;
}

function drawBar(progress, fillHex, width, height) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const r = height / 2;

  const track = new Path();
  track.addRoundedRect(new Rect(0, 0, width, height), r, r);
  ctx.addPath(track);
  ctx.setFillColor(new Color(C.track));
  ctx.fillPath();

  const pct = Math.max(0, Math.min(1, progress));
  const fw = Math.max(pct > 0 ? height : 0, Math.round(width * pct));
  if (fw > 0) {
    const fill = new Path();
    fill.addRoundedRect(new Rect(0, 0, fw, height), r, r);
    ctx.addPath(fill);
    ctx.setFillColor(new Color(fillHex));
    ctx.fillPath();
  }
  return ctx.getImage();
}

function drawRing(progress, fillHex, size, stroke, label) {
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - stroke) / 2 - 1;

  ctx.setStrokeColor(new Color(C.track));
  ctx.setLineWidth(stroke);
  ctx.strokeEllipse(new Rect(cx - r, cy - r, r * 2, r * 2));

  const pct = Math.max(0, Math.min(1, progress));
  if (pct > 0) {
    const steps = Math.max(12, Math.round(72 * pct));
    const start = -Math.PI / 2;
    const sweep = Math.PI * 2 * pct;
    const path = new Path();
    for (let i = 0; i <= steps; i++) {
      const a = start + (sweep * i) / steps;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) path.move(new Point(x, y));
      else path.addLine(new Point(x, y));
    }
    ctx.addPath(path);
    ctx.setStrokeColor(new Color(fillHex));
    ctx.setLineWidth(stroke);
    ctx.strokePath();

    // Rounded end caps
    const cap = stroke / 2;
    ctx.setFillColor(new Color(fillHex));
    for (const a of [start, start + sweep]) {
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      ctx.fillEllipse(new Rect(x - cap, y - cap, stroke, stroke));
    }
  }

  if (label) {
    const fs = Math.round(size * 0.24);
    ctx.setFont(Font.boldRoundedSystemFont(fs));
    ctx.setTextColor(new Color(C.text));
    ctx.setTextAlignedCenter();
    const lh = fs * 1.2;
    ctx.drawTextInRect(label, new Rect(0, cy - lh / 2, size, lh));
  }
  return ctx.getImage();
}

/**
 * Draws a full-month Apple Health-style calendar: weekday headers (S M T W T F S) and a circle per day
 * with the day number inside. Partial days fill clockwise like the Move ring; 100% fills the whole circle solid.
 */
function drawMonthCalendar(opts) {
  const { firstWeekday, daysInMonth, todayDay, cells, color, isOverall, diam, gapX, gapY, stroke, fontSize, headerSize } = opts;
  const rows = Math.ceil((firstWeekday + daysInMonth) / 7);
  const pad = 2;
  const headerH = headerSize + 6;
  const width = 7 * diam + 6 * gapX + pad * 2;
  const height = headerH + rows * diam + (rows - 1) * gapY + pad * 2;

  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  ctx.setFont(Font.semiboldSystemFont(headerSize));
  ctx.setTextColor(new Color(C.faint));
  ctx.setTextAlignedCenter();
  for (let c = 0; c < 7; c++) {
    const x = pad + c * (diam + gapX);
    ctx.drawTextInRect(letters[c], new Rect(x, pad, diam, headerSize + 3));
  }

  const r = (diam - stroke) / 2;

  for (let d = 1; d <= daysInMonth; d++) {
    const idx = firstWeekday + (d - 1);
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const x = pad + col * (diam + gapX);
    const y = pad + headerH + row * (diam + gapY);
    const cx = x + diam / 2;
    const cy = y + diam / 2;
    const isFuture = d > todayDay;
    const isToday = d === todayDay;
    const raw = cells[d - 1];

    let pct = null;
    let failed = false;
    if (!isFuture) {
      if (isOverall) {
        if (typeof raw === 'number') pct = Math.max(0, Math.min(1, raw));
      } else {
        if (raw === 'done') pct = 1;
        else if (raw === 'partial') pct = 0.5;
        else if (raw === 'open') pct = 0;
        else if (raw === 'failed') failed = true;
      }
    }

    let textColor = C.faint;
    let textAlpha = isFuture ? 0.42 : 0.75;

    if (!isFuture && pct !== null && pct >= 0.999) {
      // 100% done: entire circle turns solid purple (or habit color)!
      ctx.setFillColor(new Color(color));
      ctx.fillEllipse(new Rect(x, y, diam, diam));
      textColor = '#0B0B0D';
      textAlpha = 1;
    } else if (!isFuture && failed) {
      ctx.setStrokeColor(new Color(C.danger, 0.9));
      ctx.setLineWidth(stroke);
      ctx.strokeEllipse(new Rect(cx - r, cy - r, r * 2, r * 2));
      textColor = C.text;
      textAlpha = 0.9;
    } else if (!isFuture && pct !== null) {
      // Track ring
      ctx.setStrokeColor(new Color(C.track));
      ctx.setLineWidth(stroke);
      ctx.strokeEllipse(new Rect(cx - r, cy - r, r * 2, r * 2));

      // Move-ring style clockwise fill arc
      if (pct > 0) {
        const steps = Math.max(10, Math.round(48 * pct));
        const start = -Math.PI / 2;
        const sweep = Math.PI * 2 * pct;
        const path = new Path();
        for (let i = 0; i <= steps; i++) {
          const a = start + (sweep * i) / steps;
          const px = cx + r * Math.cos(a);
          const py = cy + r * Math.sin(a);
          if (i === 0) path.move(new Point(px, py));
          else path.addLine(new Point(px, py));
        }
        ctx.addPath(path);
        ctx.setStrokeColor(new Color(color));
        ctx.setLineWidth(stroke);
        ctx.strokePath();

        // Rounded arc caps
        const cap = stroke / 2;
        ctx.setFillColor(new Color(color));
        for (const a of [start, start + sweep]) {
          ctx.fillEllipse(new Rect(cx + r * Math.cos(a) - cap, cy + r * Math.sin(a) - cap, stroke, stroke));
        }
      }
      textColor = pct > 0 ? C.text : C.dim;
      textAlpha = 1;
    }

    if (isToday) {
      ctx.setStrokeColor(new Color(C.text, 0.75));
      ctx.setLineWidth(1.2);
      ctx.strokeEllipse(new Rect(x - 1.2, y - 1.2, diam + 2.4, diam + 2.4));
    }

    ctx.setFont(Font.boldRoundedSystemFont(fontSize));
    ctx.setTextColor(new Color(textColor, textAlpha));
    ctx.setTextAlignedCenter();
    const lh = fontSize * 1.22;
    ctx.drawTextInRect(String(d), new Rect(x, cy - lh / 2, diam, lh));
  }

  return { img: ctx.getImage(), size: new Size(width, height) };
}

function fmt(n) {
  return Math.round(n).toLocaleString();
}

function addText(parent, str, opts = {}) {
  const t = parent.addText(String(str));
  if (opts.font) t.font = opts.font;
  t.textColor = new Color(opts.color || C.text);
  if (opts.lines) t.lineLimit = opts.lines;
  if (opts.minScale) t.minimumScaleFactor = opts.minScale;
  return t;
}

// 1. CALORIES + WHAT'S BEEN EATEN TODAY
function renderCalories(w, cal, family) {
  const remaining = cal.goal - cal.eaten;
  const over = cal.eaten > cal.goal + OVER_GRACE;
  const display = over ? Math.abs(remaining) : Math.max(0, remaining);
  const used = Math.min(1, Math.max(0, cal.eaten / Math.max(1, cal.goal)));
  const barColor = over ? C.danger : C.accent;
  const meals = cal.meals || [];

  w.backgroundGradient = makeBg(over ? '#1D1012' : '#1B120E');
  w.url = APP_URL;

  if (family === 'small') {
    addText(w, over ? '🔥 Over by' : '🔥 Calories', { font: Font.semiboldSystemFont(11), color: C.dim });
    w.addSpacer(4);
    const numRow = w.addStack();
    numRow.bottomAlignContent();
    addText(numRow, fmt(display), { font: Font.boldRoundedSystemFont(28), color: over ? C.danger : C.text, minScale: 0.7, lines: 1 });
    numRow.addSpacer(4);
    addText(numRow, over ? 'over' : 'left', { font: Font.mediumSystemFont(11), color: C.dim });
    w.addSpacer(5);
    const barImg = w.addImage(drawBar(used, barColor, 130, 5));
    barImg.imageSize = new Size(130, 5);
    w.addSpacer(7);
    if (meals.length === 0) {
      addText(w, 'Nothing eaten yet', { font: Font.mediumSystemFont(10.5), color: C.faint });
    } else {
      for (const m of meals.slice(0, 2)) {
        const r = w.addStack();
        r.centerAlignContent();
        addText(r, m.name, { font: Font.mediumSystemFont(10.5), color: C.text, lines: 1 });
        r.addSpacer();
        addText(r, fmt(m.calories), { font: Font.boldSystemFont(10), color: C.dim });
        w.addSpacer(2);
      }
      if (meals.length > 2) addText(w, \`+\${meals.length - 2} more\`, { font: Font.mediumSystemFont(9.5), color: C.faint });
    }
    w.addSpacer();
    return;
  }

  if (family === 'medium') {
    const cols = w.addStack();
    cols.topAlignContent();

    // Left: budget + macros
    const left = cols.addStack();
    left.layoutVertically();
    addText(left, over ? '🔥 Over by' : '🔥 Remaining', { font: Font.semiboldSystemFont(11), color: C.dim });
    left.addSpacer(2);
    addText(left, fmt(display), { font: Font.boldRoundedSystemFont(32), color: over ? C.danger : C.text, minScale: 0.75, lines: 1 });
    addText(left, \`\${fmt(cal.eaten)} / \${fmt(cal.goal)} kcal\`, { font: Font.mediumSystemFont(10.5), color: C.dim, lines: 1 });
    left.addSpacer(6);
    const barImg = left.addImage(drawBar(used, barColor, 126, 6));
    barImg.imageSize = new Size(126, 6);
    left.addSpacer(8);
    const mRow = left.addStack();
    addText(mRow, \`P \${Math.round(cal.protein)}\`, { font: Font.semiboldSystemFont(10.5), color: C.protein });
    mRow.addSpacer(6);
    addText(mRow, \`C \${Math.round(cal.carbs)}\`, { font: Font.semiboldSystemFont(10.5), color: C.carbs });
    mRow.addSpacer(6);
    addText(mRow, \`F \${Math.round(cal.fat)}\`, { font: Font.semiboldSystemFont(10.5), color: C.fat });

    cols.addSpacer(14);

    // Right: what's been eaten today
    const right = cols.addStack();
    right.layoutVertically();
    addText(right, 'Eaten today', { font: Font.semiboldSystemFont(11), color: C.dim });
    right.addSpacer(5);
    if (meals.length === 0) {
      addText(right, 'No meals logged yet', { font: Font.mediumSystemFont(11.5), color: C.faint });
    } else {
      for (const m of meals.slice(0, 5)) {
        const r = right.addStack();
        r.centerAlignContent();
        addText(r, m.name, { font: Font.mediumSystemFont(11.5), color: C.text, lines: 1 });
        r.addSpacer(4);
        addText(r, fmt(m.calories), { font: Font.boldSystemFont(10.5), color: C.accent });
        right.addSpacer(3);
      }
      if (meals.length > 5) {
        addText(right, \`+\${meals.length - 5} more\`, { font: Font.mediumSystemFont(10), color: C.faint });
      }
    }
    return;
  }

  // Large
  const head = w.addStack();
  head.centerAlignContent();
  addText(head, over ? '🔥 Over budget' : '🔥 Calories today', { font: Font.semiboldSystemFont(12), color: C.dim });
  head.addSpacer();
  addText(head, \`\${fmt(cal.eaten)} / \${fmt(cal.goal)} kcal\`, { font: Font.semiboldSystemFont(11.5), color: C.dim });
  w.addSpacer(6);

  const numRow = w.addStack();
  numRow.bottomAlignContent();
  addText(numRow, fmt(display), { font: Font.boldRoundedSystemFont(36), color: over ? C.danger : C.text, lines: 1 });
  numRow.addSpacer(6);
  addText(numRow, over ? 'kcal over' : 'kcal left', { font: Font.mediumSystemFont(13), color: C.dim });
  w.addSpacer(6);
  const barImg = w.addImage(drawBar(used, barColor, 290, 7));
  barImg.imageSize = new Size(290, 7);
  w.addSpacer(10);

  const macros = w.addStack();
  for (const [i, [lbl, val, goal, col]] of [
    ['Protein', cal.protein, cal.proteinGoal, C.protein],
    ['Carbs', cal.carbs, cal.carbsGoal, C.carbs],
    ['Fat', cal.fat, cal.fatGoal, C.fat],
  ].entries()) {
    const c = macros.addStack();
    c.layoutVertically();
    addText(c, lbl, { font: Font.semiboldSystemFont(11), color: col });
    addText(c, \`\${Math.round(val)}/\${Math.round(goal)}g\`, { font: Font.boldSystemFont(12.5), color: C.text });
    if (i < 2) macros.addSpacer();
  }
  w.addSpacer(12);
  addText(w, 'Eaten today', { font: Font.semiboldSystemFont(11.5), color: C.dim });
  w.addSpacer(5);
  if (meals.length === 0) {
    addText(w, 'No meals logged yet', { font: Font.mediumSystemFont(12), color: C.faint });
  } else {
    for (const m of meals.slice(0, 7)) {
      const r = w.addStack();
      r.centerAlignContent();
      addText(r, MEAL_ICON[m.mealType] || '🍽️', { font: Font.systemFont(11) });
      r.addSpacer(6);
      addText(r, m.name, { font: Font.mediumSystemFont(12), color: C.text, lines: 1 });
      r.addSpacer();
      addText(r, \`\${fmt(m.calories)} kcal\`, { font: Font.boldSystemFont(11), color: C.dim });
      w.addSpacer(4);
    }
  }
  w.addSpacer();
}

// 2. TRAINING RANK + TODAY'S TRAINING
function renderTrain(w, ex, family) {
  const items = ex.todayItems || [];
  w.backgroundGradient = makeBg('#0D1611');
  w.url = APP_URL + '/train';

  if (family === 'small') {
    addText(w, '💪 Training', { font: Font.semiboldSystemFont(11), color: C.dim });
    w.addSpacer(5);
    addText(w, \`\${ex.rankEmoji} \${ex.rankTitle}\`, {
      font: Font.boldRoundedSystemFont(18),
      color: ex.rankColor || C.burn,
      minScale: 0.7,
      lines: 1,
    });
    w.addSpacer(4);
    addText(w, ex.burnedToday > 0 ? \`\${fmt(ex.burnedToday)} kcal burned\` : 'Rest day so far', {
      font: Font.semiboldSystemFont(11),
      color: ex.burnedToday > 0 ? C.burn : C.dim,
      lines: 1,
    });
    w.addSpacer(6);
    if (items.length > 0) {
      for (const it of items.slice(0, 2)) {
        addText(w, \`• \${it.name}\`, { font: Font.mediumSystemFont(10.5), color: C.text, lines: 1 });
      }
    } else if (ex.topExercise) {
      addText(w, \`Top: \${ex.topExercise}\`, { font: Font.mediumSystemFont(10), color: C.dim, lines: 1 });
    }
    w.addSpacer();
    addText(w, \`\${ex.sessionsToday} today · \${ex.sessionsThisWeek} this week\`, { font: Font.semiboldSystemFont(10), color: C.dim, lines: 1 });
    return;
  }

  if (family === 'medium') {
    const cols = w.addStack();
    cols.topAlignContent();

    // Left: Rank + stats
    const left = cols.addStack();
    left.layoutVertically();
    addText(left, '💪 Training rank', { font: Font.semiboldSystemFont(11), color: C.dim });
    left.addSpacer(4);
    addText(left, \`\${ex.rankEmoji} \${ex.rankTitle}\`, {
      font: Font.boldRoundedSystemFont(20),
      color: ex.rankColor || C.burn,
      minScale: 0.75,
      lines: 1,
    });
    if (ex.topExercise) {
      left.addSpacer(3);
      addText(left, ex.topExercise, { font: Font.mediumSystemFont(10.5), color: C.dim, lines: 1 });
    }
    left.addSpacer(10);
    addText(left, \`\${fmt(ex.burnedToday)} kcal\`, { font: Font.boldRoundedSystemFont(22), color: C.burn, lines: 1 });
    addText(left, \`\${ex.sessionsToday} today · \${ex.sessionsThisWeek} this week\`, { font: Font.mediumSystemFont(10.5), color: C.dim, lines: 1 });

    cols.addSpacer(14);

    // Right: Done today
    const right = cols.addStack();
    right.layoutVertically();
    addText(right, 'Done today', { font: Font.semiboldSystemFont(11), color: C.dim });
    right.addSpacer(5);
    if (items.length === 0) {
      addText(right, 'No workout logged yet', { font: Font.mediumSystemFont(11.5), color: C.faint });
    } else {
      for (const it of items.slice(0, 4)) {
        addText(right, it.name, { font: Font.semiboldSystemFont(11.5), color: C.text, lines: 1 });
        addText(right, it.detail, { font: Font.mediumSystemFont(10), color: C.dim, lines: 1 });
        right.addSpacer(4);
      }
      if (items.length > 4) addText(right, \`+\${items.length - 4} more\`, { font: Font.mediumSystemFont(10), color: C.faint });
    }
    return;
  }

  // Large
  const head = w.addStack();
  head.centerAlignContent();
  addText(head, '💪 Training', { font: Font.semiboldSystemFont(12), color: C.dim });
  head.addSpacer();
  addText(head, \`\${ex.sessionsToday} today · \${ex.sessionsThisWeek} this week\`, { font: Font.semiboldSystemFont(11.5), color: C.dim });
  w.addSpacer(8);
  addText(w, \`\${ex.rankEmoji} \${ex.rankTitle}\`, { font: Font.boldRoundedSystemFont(28), color: ex.rankColor || C.burn, lines: 1 });
  if (ex.topExercise) addText(w, \`Top: \${ex.topExercise}\`, { font: Font.mediumSystemFont(12), color: C.dim, lines: 1 });
  w.addSpacer(8);
  addText(w, \`\${fmt(ex.burnedToday)} kcal burned today\`, { font: Font.boldSystemFont(14), color: C.burn });
  w.addSpacer(12);
  addText(w, 'Done today', { font: Font.semiboldSystemFont(12), color: C.dim });
  w.addSpacer(6);
  if (items.length === 0) {
    addText(w, 'No workout logged yet today.', { font: Font.mediumSystemFont(12), color: C.faint });
  } else {
    for (const it of items.slice(0, 7)) {
      const r = w.addStack();
      r.centerAlignContent();
      const info = r.addStack();
      info.layoutVertically();
      addText(info, it.name, { font: Font.semiboldSystemFont(12.5), color: C.text, lines: 1 });
      addText(info, it.detail, { font: Font.mediumSystemFont(10.5), color: C.dim, lines: 1 });
      r.addSpacer();
      if (it.calories > 0) addText(r, \`\${fmt(it.calories)} kcal\`, { font: Font.boldSystemFont(11), color: C.burn });
      w.addSpacer(5);
    }
  }
  w.addSpacer();
}

// 3. HABITS % COMPLETED TODAY
function renderHabits(w, hab, family) {
  const pct = typeof hab.pct === 'number' ? hab.pct : hab.total ? Math.round((hab.done / hab.total) * 100) : 0;
  const allDone = hab.total > 0 && hab.done === hab.total;
  const ringColor = allDone ? C.burn : C.habit;

  w.backgroundGradient = makeBg('#15111D');
  w.url = APP_URL + '/habits';

  if (family === 'small') {
    const head = w.addStack();
    head.centerAlignContent();
    addText(head, '✨ Habits', { font: Font.semiboldSystemFont(11), color: C.dim });
    head.addSpacer();
    addText(head, \`\${hab.done}/\${hab.total}\`, { font: Font.boldSystemFont(11), color: allDone ? C.burn : C.text });
    w.addSpacer();

    const mid = w.addStack();
    mid.addSpacer();
    const ring = mid.addImage(drawRing(pct / 100, ringColor, 82, 9, \`\${pct}%\`));
    ring.imageSize = new Size(82, 82);
    mid.addSpacer();

    w.addSpacer();
    const foot = w.addStack();
    foot.centerAlignContent();
    addText(foot, allDone ? 'Perfect day' : \`\${hab.total - hab.done} left\`, { font: Font.semiboldSystemFont(11), color: allDone ? C.burn : C.dim });
    foot.addSpacer();
    if (hab.perfectStreak > 0) addText(foot, \`\${hab.perfectStreak}🔥\`, { font: Font.boldSystemFont(11), color: C.accent });
    return;
  }

  if (family === 'medium') {
    const cols = w.addStack();
    cols.centerAlignContent();

    // Left: big % ring
    const left = cols.addStack();
    left.layoutVertically();
    left.centerAlignContent();
    const ring = left.addImage(drawRing(pct / 100, ringColor, 86, 9, \`\${pct}%\`));
    ring.imageSize = new Size(86, 86);
    left.addSpacer(6);
    addText(left, allDone ? 'Perfect day' : \`\${hab.done} of \${hab.total} done\`, { font: Font.semiboldSystemFont(11), color: allDone ? C.burn : C.dim });
    if (hab.perfectStreak > 0) {
      addText(left, \`🔥 \${hab.perfectStreak}d streak\`, { font: Font.boldSystemFont(10.5), color: C.accent });
    }

    cols.addSpacer(16);

    // Right: checklist
    const right = cols.addStack();
    right.layoutVertically();
    if (hab.total === 0) {
      addText(right, 'Nothing scheduled today', { font: Font.mediumSystemFont(12), color: C.dim });
    } else {
      for (const item of hab.items.slice(0, 5)) {
        const r = right.addStack();
        r.centerAlignContent();
        addText(r, item.done ? '✅' : item.emoji, { font: Font.systemFont(11.5) });
        r.addSpacer(5);
        addText(r, item.name, { font: Font.mediumSystemFont(12), color: item.done ? C.faint : C.text, lines: 1 });
        r.addSpacer();
        if (item.streak > 0) addText(r, \`\${item.streak}🔥\`, { font: Font.boldSystemFont(10.5), color: C.accent });
        right.addSpacer(4);
      }
    }
    return;
  }

  // Large
  const top = w.addStack();
  top.centerAlignContent();
  const ring = top.addImage(drawRing(pct / 100, ringColor, 72, 8, \`\${pct}%\`));
  ring.imageSize = new Size(72, 72);
  top.addSpacer(14);
  const info = top.addStack();
  info.layoutVertically();
  addText(info, '✨ Habits today', { font: Font.semiboldSystemFont(12), color: C.habit });
  addText(info, allDone ? 'Perfect day' : \`\${hab.done} of \${hab.total} done\`, { font: Font.boldSystemFont(18), color: C.text });
  if (hab.perfectStreak > 0) addText(info, \`🔥 \${hab.perfectStreak} perfect days in a row\`, { font: Font.mediumSystemFont(11.5), color: C.accent });

  w.addSpacer(12);
  for (const item of hab.items.slice(0, 8)) {
    const r = w.addStack();
    r.centerAlignContent();
    addText(r, item.done ? '✅' : item.emoji, { font: Font.systemFont(13) });
    r.addSpacer(7);
    addText(r, item.name, { font: Font.mediumSystemFont(13), color: item.done ? C.faint : C.text, lines: 1 });
    r.addSpacer();
    if (item.streak > 0) addText(r, \`\${item.streak}🔥\`, { font: Font.boldSystemFont(11.5), color: C.accent });
    w.addSpacer(5);
  }
  w.addSpacer();
}

// 4. HABITS FULL-MONTH CALENDAR WITH MOVE-STYLE FILLING CIRCLES (SOLID PURPLE AT 100%)
function renderHabits30(w, h30, family, filterName) {
  w.backgroundGradient = makeBg('#15111D');
  w.url = APP_URL + '/habits-stats';

  if (!h30 || !h30.monthDays) {
    addText(w, '✨ Monthly Habits', { font: Font.boldSystemFont(13), color: C.habit });
    w.addSpacer(6);
    addText(w, 'Open Ember once to sync your monthly calendar.', { font: Font.mediumSystemFont(12), color: C.dim });
    return;
  }

  let match = null;
  if (filterName) {
    const q = filterName.toLowerCase();
    match = (h30.habits || []).find((h) => h.name.toLowerCase().includes(q)) || null;
  }

  const title = match ? \`\${match.emoji} \${match.name}\` : \`✨ \${h30.monthLabel || 'This Month'}\`;
  const color = match ? match.color : C.habit;
  const rate = match ? match.rate30 : (typeof h30.monthRate === 'number' ? h30.monthRate : h30.rate30);
  const cells = match && match.monthDays ? match.monthDays : h30.monthDays;
  const isOverall = !match;
  const rows = Math.ceil((h30.firstWeekday + h30.daysInMonth) / 7);

  if (family === 'small') {
    const head = w.addStack();
    head.centerAlignContent();
    addText(head, title, { font: Font.semiboldSystemFont(11), color: C.text, lines: 1 });
    head.addSpacer();
    addText(head, \`\${rate}%\`, { font: Font.boldSystemFont(11), color });
    w.addSpacer(4);

    const diam = rows >= 6 ? 15.5 : 17.5;
    const gapY = rows >= 6 ? 2 : 3;
    const cal = drawMonthCalendar({
      firstWeekday: h30.firstWeekday,
      daysInMonth: h30.daysInMonth,
      todayDay: h30.todayDay,
      cells,
      color,
      isOverall,
      diam,
      gapX: 2.5,
      gapY,
      stroke: 2.1,
      fontSize: 7.5,
      headerSize: 7.5,
    });
    const wrap = w.addStack();
    wrap.addSpacer();
    const img = wrap.addImage(cal.img);
    img.imageSize = cal.size;
    wrap.addSpacer();
    w.addSpacer();
    return;
  }

  if (family === 'medium') {
    const cols = w.addStack();
    cols.centerAlignContent();

    // Left: Full-month calendar with filling rings
    const diam = rows >= 6 ? 18 : 20.5;
    const gapY = rows >= 6 ? 2.5 : 3.5;
    const cal = drawMonthCalendar({
      firstWeekday: h30.firstWeekday,
      daysInMonth: h30.daysInMonth,
      todayDay: h30.todayDay,
      cells,
      color,
      isOverall,
      diam,
      gapX: 3.5,
      gapY,
      stroke: 2.4,
      fontSize: 8.5,
      headerSize: 8,
    });
    const calImg = cols.addImage(cal.img);
    calImg.imageSize = cal.size;

    cols.addSpacer(14);

    // Right: Month summary + top habits
    const right = cols.addStack();
    right.layoutVertically();
    addText(right, title, { font: Font.semiboldSystemFont(11.5), color: C.dim, lines: 1 });
    right.addSpacer(2);
    addText(right, \`\${rate}%\`, { font: Font.boldRoundedSystemFont(28), color, lines: 1 });
    addText(
      right,
      match
        ? (match.streak > 0 ? \`🔥 \${match.streak}d streak\` : 'This month')
        : \`\${h30.monthPerfect ?? h30.perfect30} perfect day\${(h30.monthPerfect ?? h30.perfect30) === 1 ? '' : 's'}\`,
      { font: Font.mediumSystemFont(10.5), color: C.dim, lines: 1 }
    );
    if (!match && (h30.habits || []).length > 0) {
      right.addSpacer(8);
      for (const h of h30.habits.slice(0, 3)) {
        const r = right.addStack();
        r.centerAlignContent();
        addText(r, \`\${h.emoji} \${h.name}\`, { font: Font.mediumSystemFont(10.5), color: C.text, lines: 1 });
        r.addSpacer();
        addText(r, \`\${h.rate30}%\`, { font: Font.boldSystemFont(10), color: h.color });
        right.addSpacer(2);
      }
    }
    return;
  }

  // Large: Spacious Apple Health-style full-month calendar
  const head = w.addStack();
  head.centerAlignContent();
  addText(head, title, { font: Font.boldSystemFont(15), color: C.text, lines: 1 });
  head.addSpacer();
  addText(
    head,
    match ? \`\${rate}%\` : \`\${rate}% · \${h30.monthPerfect ?? h30.perfect30} perfect\`,
    { font: Font.boldSystemFont(12.5), color }
  );
  w.addSpacer(10);

  const diam = rows >= 6 ? 34 : 38;
  const gapY = rows >= 6 ? 6 : 8;
  const cal = drawMonthCalendar({
    firstWeekday: h30.firstWeekday,
    daysInMonth: h30.daysInMonth,
    todayDay: h30.todayDay,
    cells,
    color,
    isOverall,
    diam,
    gapX: 6,
    gapY,
    stroke: 3.4,
    fontSize: 13,
    headerSize: 10.5,
  });
  const wrap = w.addStack();
  wrap.addSpacer();
  const img = wrap.addImage(cal.img);
  img.imageSize = cal.size;
  wrap.addSpacer();
  w.addSpacer();
}

// BONUS: ALL-IN-ONE DASHBOARD (blank parameter)
function renderAll(w, bundle, family) {
  const { calories: cal, habits: hab, exercise: ex } = bundle;
  const remaining = cal.goal - cal.eaten;
  const over = cal.eaten > cal.goal + OVER_GRACE;
  const display = over ? Math.abs(remaining) : Math.max(0, remaining);
  const used = Math.min(1, Math.max(0, cal.eaten / Math.max(1, cal.goal)));
  const pct = typeof hab.pct === 'number' ? hab.pct : hab.total ? Math.round((hab.done / hab.total) * 100) : 0;

  w.backgroundGradient = makeBg('#161116');
  w.url = APP_URL;

  if (family === 'small') {
    addText(w, '🔥 EMBER', { font: Font.boldSystemFont(10), color: C.accent });
    w.addSpacer(6);
    addText(w, fmt(display), { font: Font.boldRoundedSystemFont(28), color: over ? C.danger : C.text, lines: 1 });
    addText(w, over ? 'kcal over' : 'kcal left', { font: Font.mediumSystemFont(11), color: C.dim });
    w.addSpacer(6);
    const barImg = w.addImage(drawBar(used, over ? C.danger : C.accent, 130, 5));
    barImg.imageSize = new Size(130, 5);
    w.addSpacer();
    const foot = w.addStack();
    foot.centerAlignContent();
    addText(foot, \`✨ \${pct}%\`, { font: Font.boldSystemFont(11.5), color: C.habit });
    foot.addSpacer();
    addText(foot, \`\${ex.rankEmoji} \${ex.sessionsThisWeek}w\`, { font: Font.boldSystemFont(11.5), color: C.burn });
    return;
  }

  const cols = w.addStack();
  cols.topAlignContent();

  const left = cols.addStack();
  left.layoutVertically();
  addText(left, over ? '🔥 Over by' : '🔥 Remaining', { font: Font.semiboldSystemFont(11), color: C.dim });
  left.addSpacer(2);
  addText(left, fmt(display), { font: Font.boldRoundedSystemFont(30), color: over ? C.danger : C.text, minScale: 0.75, lines: 1 });
  left.addSpacer(4);
  const calBar = left.addImage(drawBar(used, over ? C.danger : C.accent, 132, 6));
  calBar.imageSize = new Size(132, 6);
  left.addSpacer(6);
  addText(left, \`P \${Math.round(cal.protein)} · C \${Math.round(cal.carbs)} · F \${Math.round(cal.fat)}\`, {
    font: Font.mediumSystemFont(10.5),
    color: C.dim,
    lines: 1,
  });
  left.addSpacer(8);
  addText(left, \`\${ex.rankEmoji} \${ex.rankTitle} · \${ex.sessionsThisWeek} wk\`, {
    font: Font.semiboldSystemFont(11),
    color: ex.rankColor || C.burn,
    lines: 1,
  });

  cols.addSpacer(14);

  const right = cols.addStack();
  right.layoutVertically();
  const hHead = right.addStack();
  hHead.centerAlignContent();
  addText(hHead, '✨ Habits', { font: Font.semiboldSystemFont(11), color: C.dim });
  hHead.addSpacer();
  addText(hHead, \`\${pct}%\`, { font: Font.boldSystemFont(11), color: pct === 100 ? C.burn : C.habit });
  right.addSpacer(5);

  const limit = family === 'large' ? 8 : 4;
  if (hab.total === 0) {
    addText(right, 'Rest day', { font: Font.mediumSystemFont(12), color: C.dim });
  } else {
    for (const item of hab.items.slice(0, limit)) {
      const r = right.addStack();
      r.centerAlignContent();
      addText(r, item.done ? '✅' : item.emoji, { font: Font.systemFont(11) });
      r.addSpacer(5);
      addText(r, item.name, { font: Font.mediumSystemFont(11.5), color: item.done ? C.faint : C.text, lines: 1 });
      r.addSpacer();
      if (item.streak > 0) addText(r, \`\${item.streak}🔥\`, { font: Font.boldSystemFont(10), color: C.accent });
      right.addSpacer(3);
    }
  }
}

async function main() {
  const w = new ListWidget();
  w.setPadding(14, 15, 14, 15);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  const { data } = await loadSnapshot();
  if (!data || !data.today) {
    w.backgroundGradient = makeBg('#16161A');
    w.url = APP_URL;
    addText(w, '🔥 Ember', { font: Font.boldSystemFont(14), color: C.accent });
    w.addSpacer(6);
    addText(w, 'Open Ember once to sync your data, then refresh this widget.', {
      font: Font.mediumSystemFont(12),
      color: C.dim,
    });
  } else {
    const raw = (args.widgetParameter || 'all').trim();
    const [modePart, ...rest] = raw.split(':');
    const mode = modePart.trim().toLowerCase();
    const filter = rest.join(':').trim();
    const family = config.widgetFamily || 'medium';
    const bundle = activeBundle(data);

    if (mode === 'calories' || mode === 'cal') renderCalories(w, bundle.calories, family);
    else if (mode === 'train' || mode === 'training' || mode === 'exercise') renderTrain(w, bundle.exercise, family);
    else if (mode === 'habits30' || mode === '30' || mode === 'grid') renderHabits30(w, bundle.habits30, family, filter);
    else if (mode === 'habits' || mode === 'habit') renderHabits(w, bundle.habits, family);
    else renderAll(w, bundle, family);
  }

  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}

await main();
`;
}
