// Generates a ready-to-paste iOS Scriptable widget script wired to the user's personal /api/widget feed.
// One script powers all 4 Ember widgets via the iOS Widget Parameter:
//   (empty) or "all" → All-in-one dashboard (Calories + Habits + Training)
//   "calories"       → Calories & macros
//   "habits"         → Today's habits & streaks
//   "train"          → Training rank, burned kcal & sessions

export const EMBER_WEB_URL = 'https://bryanjessy-ember.expo.app';

export function widgetFeedUrl(token: string, origin = EMBER_WEB_URL): string {
  return `${origin.replace(/\/$/, '')}/api/widget?token=${encodeURIComponent(token)}`;
}

export function buildScriptableScript(token: string, origin = EMBER_WEB_URL): string {
  const feedUrl = widgetFeedUrl(token, origin);
  const appUrl = origin.replace(/\/$/, '');

  return `// Ember Widgets for iPhone (Scriptable)
// Widget Parameter options:
//   (blank) or "all"  -> All-in-one dashboard (Calories + Habits + Training)
//   "calories"        -> Calories & macros
//   "habits"          -> Habits checklist & streaks
//   "train"           -> Training rank & sessions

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

function renderCalories(w, cal, family) {
  const remaining = cal.goal - cal.eaten;
  const over = cal.eaten > cal.goal + OVER_GRACE;
  const display = over ? Math.abs(remaining) : Math.max(0, remaining);
  const used = Math.min(1, Math.max(0, cal.eaten / Math.max(1, cal.goal)));
  const barColor = over ? C.danger : C.accent;

  w.backgroundGradient = makeBg(over ? '#1D1012' : '#1B120E');
  w.url = APP_URL;

  const head = w.addStack();
  head.centerAlignContent();
  addText(head, over ? '🔥 Over by' : '🔥 Calories', { font: Font.semiboldSystemFont(12), color: C.dim });
  head.addSpacer();
  if (family !== 'small') {
    addText(head, \`\${fmt(cal.eaten)} / \${fmt(cal.goal)} kcal\`, { font: Font.mediumSystemFont(11), color: C.dim });
  }

  w.addSpacer(family === 'small' ? 8 : 6);

  const numRow = w.addStack();
  numRow.bottomAlignContent();
  addText(numRow, fmt(display), {
    font: Font.boldRoundedSystemFont(family === 'small' ? 32 : 36),
    color: over ? C.danger : C.text,
    minScale: 0.7,
    lines: 1,
  });
  numRow.addSpacer(6);
  const unit = numRow.addStack();
  unit.layoutVertically();
  addText(unit, over ? 'kcal over' : 'kcal left', { font: Font.mediumSystemFont(12), color: C.dim });
  unit.addSpacer(5);

  w.addSpacer(6);
  const barImg = w.addImage(drawBar(used, barColor, family === 'small' ? 130 : 290, 7));
  barImg.imageSize = new Size(family === 'small' ? 130 : 290, 7);

  if (family === 'small') {
    w.addSpacer();
    addText(w, \`\${fmt(cal.eaten)} eaten · \${fmt(cal.burned)} burned\`, { font: Font.mediumSystemFont(10), color: C.dim, lines: 1 });
    return;
  }

  w.addSpacer(10);
  const macros = w.addStack();
  macros.centerAlignContent();
  const cols = [
    ['Protein', cal.protein, cal.proteinGoal, C.protein],
    ['Carbs', cal.carbs, cal.carbsGoal, C.carbs],
    ['Fat', cal.fat, cal.fatGoal, C.fat],
  ];
  for (let i = 0; i < cols.length; i++) {
    const [label, val, goal, color] = cols[i];
    const col = macros.addStack();
    col.layoutVertically();
    addText(col, label, { font: Font.semiboldSystemFont(11), color });
    col.addSpacer(2);
    addText(col, \`\${Math.round(val)}/\${Math.round(goal)}g\`, { font: Font.boldSystemFont(13), color: C.text });
    if (i < cols.length - 1) macros.addSpacer();
  }
}

function renderHabits(w, hab, family) {
  const allDone = hab.total > 0 && hab.done === hab.total;
  const pct = hab.total > 0 ? hab.done / hab.total : 0;
  const maxRows = family === 'large' ? 10 : family === 'medium' ? 4 : 4;

  w.backgroundGradient = makeBg('#15111D');
  w.url = APP_URL + '/habits';

  const head = w.addStack();
  head.centerAlignContent();
  addText(head, '✨ Habits', { font: Font.semiboldSystemFont(12), color: C.dim });
  head.addSpacer();
  addText(head, \`\${hab.done}/\${hab.total}\`, { font: Font.boldSystemFont(12), color: allDone ? C.burn : C.text });

  w.addSpacer(6);
  const barW = family === 'small' ? 130 : 290;
  const barImg = w.addImage(drawBar(pct, allDone ? C.burn : C.habit, barW, 6));
  barImg.imageSize = new Size(barW, 6);
  w.addSpacer(8);

  if (hab.total === 0) {
    addText(w, 'Nothing scheduled today', { font: Font.mediumSystemFont(12), color: C.dim });
    w.addSpacer();
    return;
  }

  for (const item of hab.items.slice(0, maxRows)) {
    const row = w.addStack();
    row.centerAlignContent();
    addText(row, item.done ? '✅' : item.emoji, { font: Font.systemFont(12) });
    row.addSpacer(6);
    addText(row, item.name, {
      font: Font.mediumSystemFont(12.5),
      color: item.done ? C.faint : C.text,
      lines: 1,
    });
    row.addSpacer();
    if (item.streak > 0) {
      addText(row, \`\${item.streak}🔥\`, { font: Font.boldSystemFont(11), color: C.accent });
    }
    w.addSpacer(4);
  }
  w.addSpacer();
}

function renderTrain(w, ex, family) {
  w.backgroundGradient = makeBg('#0D1611');
  w.url = APP_URL + '/train';

  const head = w.addStack();
  head.centerAlignContent();
  addText(head, '💪 Training', { font: Font.semiboldSystemFont(12), color: C.dim });
  head.addSpacer();
  addText(head, \`\${ex.rankEmoji} \${ex.rankTitle}\`, {
    font: Font.boldSystemFont(11.5),
    color: ex.rankColor || C.text,
    lines: 1,
  });

  w.addSpacer();
  addText(w, fmt(ex.burnedToday), {
    font: Font.boldRoundedSystemFont(family === 'small' ? 32 : 36),
    color: C.burn,
    lines: 1,
  });
  addText(w, 'kcal burned today', { font: Font.mediumSystemFont(12), color: C.dim });

  w.addSpacer();
  addText(w, \`\${ex.sessionsToday} today · \${ex.sessionsThisWeek} this week\`, {
    font: Font.semiboldSystemFont(11.5),
    color: C.text,
    lines: 1,
  });
  if (family !== 'small' && ex.topExercise) {
    w.addSpacer(2);
    addText(w, \`Top: \${ex.topExercise}\`, { font: Font.mediumSystemFont(11), color: C.dim, lines: 1 });
  }
}

function renderAll(w, bundle, family) {
  const { calories: cal, habits: hab, exercise: ex } = bundle;
  const remaining = cal.goal - cal.eaten;
  const over = cal.eaten > cal.goal + OVER_GRACE;
  const display = over ? Math.abs(remaining) : Math.max(0, remaining);
  const used = Math.min(1, Math.max(0, cal.eaten / Math.max(1, cal.goal)));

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
    addText(foot, \`✨ \${hab.done}/\${hab.total}\`, { font: Font.boldSystemFont(11.5), color: C.habit });
    foot.addSpacer();
    addText(foot, \`💪 \${ex.sessionsThisWeek}w\`, { font: Font.boldSystemFont(11.5), color: C.burn });
    return;
  }

  const cols = w.addStack();
  cols.topAlignContent();

  // Left: Calories + Training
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

  // Right: Habits
  const right = cols.addStack();
  right.layoutVertically();
  const hHead = right.addStack();
  hHead.centerAlignContent();
  addText(hHead, '✨ Habits', { font: Font.semiboldSystemFont(11), color: C.dim });
  hHead.addSpacer();
  const allDone = hab.total > 0 && hab.done === hab.total;
  addText(hHead, \`\${hab.done}/\${hab.total}\`, { font: Font.boldSystemFont(11), color: allDone ? C.burn : C.habit });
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
    const mode = (args.widgetParameter || 'all').trim().toLowerCase();
    const family = config.widgetFamily || 'medium';
    const bundle = activeBundle(data);
    if (mode === 'calories' || mode === 'cal') renderCalories(w, bundle.calories, family);
    else if (mode === 'habits' || mode === 'habit') renderHabits(w, bundle.habits, family);
    else if (mode === 'train' || mode === 'training' || mode === 'exercise') renderTrain(w, bundle.exercise, family);
    else renderAll(w, bundle, family);
  }

  if (config.runsInWidget) Script.setWidget(w);
  else await w.presentMedium();
  Script.complete();
}

await main();
`;
}
