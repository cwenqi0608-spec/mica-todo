(() => {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const yearString = year => String(year).padStart(4, '0');
  const dateLabel = (y, m, d) => y + '年' + m + '月' + (d ? d + '日' : '');

  // Preserve calendar dates as wall time in Hong Kong even when the Mac travels.
  function nowInHongKong() {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Hong_Kong', year: 'numeric', month: 'numeric', day: 'numeric',
      hourCycle: 'h23', hour: 'numeric', minute: 'numeric'
    }).formatToParts(new Date());
    return Object.fromEntries(parts.map(p => [p.type, Number(p.value)]));
  }

  function calendarDate(y, m, d) {
    const date = new Date(0);
    date.setUTCFullYear(y, m - 1, d);
    return date;
  }

  const daysIn = (y, m) => calendarDate(y, m + 1, 0).getUTCDate();

  function readDue(value, today) {
    const part = Mica.periodOf(value);
    if(part) value=value.slice(0,10);
    const match = /^(\d{4})-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}))?)?$/.exec(value);
    if (match) {
      const [, y, m, d = 1, h = 9, min = 0] = match.map(v => v === undefined ? v : Number(v));
      if (y > 0 && m >= 1 && m <= 12 && d > 0 && d <= daysIn(y, m) && h < 24 && min < 60) {
        return { y, m, d, h, min, part, precision: part ? 2 : match[4] ? 3 : match[3] ? 1 : 0 };
      }
    }
    const next = Math.min(1439, (Math.floor((today.hour * 60 + today.minute) / 30) + 1) * 30);
    return { y: today.year, m: today.month, d: today.day,
      h: Math.floor(next / 60), min: next % 60, precision: 1 };
  }

  window.renderDatePicker = function renderDatePicker(container, initialDue, onDone, onCancel) {
    const today = nowInHongKong();
    let { y, m, d, h, min, part, precision } = readDue(initialDue, today);
    const periodIndex = hour => hour>=18 ? 2 : hour>=12 ? 1 : 0;
    let selectedPeriod = part ? Mica.periods.indexOf(part) : periodIndex(h);
    if (part) h=[9,14,19][selectedPeriod];
    const picker = document.createElement('section');
    picker.className = 'mdp-picker';
    picker.setAttribute('aria-label', '任务时间 · 香港时间');
    const chevron = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
      '<path d="M10 3.5 5.5 8l4.5 4.5" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    picker.innerHTML = `
      <div class="mdp-options" role="group" aria-label="时间精度">
        <button type="button">月</button><button type="button">日</button><button type="button">时段</button><button type="button">分钟</button>
        <i class="mdp-lens" aria-hidden="true"><i></i></i>
      </div>
      <div class="mdp-heading">
        <strong aria-live="polite"></strong>
        <button type="button" class="mdp-prev">${chevron}</button>
        <button type="button" class="mdp-next">${chevron}</button>
      </div>
      <div class="mdp-week" aria-hidden="true">${[...'一二三四五六日'].map(t => '<span>' + t + '</span>').join('')}</div>
      <div class="mdp-calendar">
        <i class="mdp-marker" aria-hidden="true"></i>
        <div class="mdp-grid" role="group" aria-label="选择日期"></div>
      </div>
      <div class="mdp-quick">
        <button type="button"></button><button type="button"></button>
        <div class="mdp-periods" role="group" aria-label="选择时段" hidden>
          <i aria-hidden="true"></i>
          ${Mica.periods.map(p => '<button type="button" data-period="' + p.key + '">' + p.label + '</button>').join('')}
        </div>
        <div class="mdp-time" title="香港时间 · 24 小时制" role="group" aria-label="香港时间">
          <input type="text" inputmode="numeric" role="spinbutton" aria-label="时" maxlength="2" aria-valuemin="0" aria-valuemax="23" autocomplete="off">
          <span aria-hidden="true">:</span>
          <input type="text" inputmode="numeric" role="spinbutton" aria-label="分" maxlength="2" aria-valuemin="0" aria-valuemax="59" autocomplete="off">
        </div>
      </div>
      <div class="mdp-footer">
        <button type="button" class="mdp-reset">清除时间</button>
        <button type="button" class="mdp-cancel">取消</button>
        <button type="button" class="mdp-accept">确定</button>
      </div>`;
    container.replaceChildren(picker);

    const find = s => picker.querySelector(s);
    const modes = picker.querySelectorAll('.mdp-options button');
    const quick = picker.querySelectorAll('.mdp-quick > button');
    const periods = find('.mdp-periods');
    const segments = Array.from(periods.querySelectorAll('button'));
    const fields = picker.querySelectorAll('.mdp-time input');
    const grid = find('.mdp-grid');
    const prev = find('.mdp-prev'), next = find('.mdp-next');
    const track = find('.mdp-options'), lens = find('.mdp-lens');
    const calendar = find('.mdp-calendar'), marker = find('.mdp-marker');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const step = () => (track.clientWidth - 4) / modes.length;
    const pose = (x, sx = 1, sy = 1) => 'translate3d(' + x + 'px,0,0) scale(' + sx + ',' + sy + ')';
    let drag, lensFlight, previous, blockClick = false;

    // The track is 3 pt from each edge with 2 pt gutters. Work in its own
    // coordinates even while the outer sheet is materializing at a smaller scale.
    function local(event) {
      const rect = track.getBoundingClientRect();
      return { x: (event.clientX - rect.left) * track.clientWidth / (rect.width || 1),
        y: (event.clientY - rect.top) * track.clientHeight / (rect.height || 1) };
    }
    function light(index) {
      modes.forEach((button, i) => button.classList.toggle('mdp-lit', i === index));
    }
    function settle(index, held = false) {
      const x = index * step();
      const transform = getComputedStyle(lens).transform;
      const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
      lensFlight?.cancel();
      light(index);
      const lifted = held && !reduced.matches;
      const extent = lifted ? 1.06 : 1;
      lens.style.transform = pose(x, extent, lifted ? 1.16 : 1);
      if (reduced.matches || !previous) return;
      const travel = x - matrix.e;
      const force = Math.min(1, Math.abs(travel) / step());
      // Interruptions start at the presented position, never the former destination.
      lensFlight = lens.animate([
        {transform: pose(matrix.e, matrix.a, matrix.d), easing:'cubic-bezier(.24,.02,.31,.92)'},
        {transform: pose(x - travel * .37, extent + .19 * force, .99 + .04 * force), offset:.30, easing:'ease-out'},
        {transform: pose(x + travel * .038, extent - .029, held ? 1.21 : 1.065), offset:.59, easing:'ease-in-out'},
        {transform: lens.style.transform}
      ], {duration: held ? 210 : 245 + force * 95});
    }
    function selectPeriod(index) {
      selectedPeriod = index;
      periods.style.setProperty('--part', index);
      segments.forEach((button, i) => {
        button.setAttribute('aria-pressed', i === index);
        button.tabIndex = i === index ? 0 : -1;
      });
    }
    segments.forEach((button, i) => button.onclick = () => selectPeriod(i));
    periods.onkeydown = event => {
      const index = {ArrowLeft:selectedPeriod-1, ArrowRight:selectedPeriod+1,
        Home:0, End:segments.length-1}[event.key];
      if (index === undefined) return;
      event.preventDefault();
      selectPeriod(clamp(index,0,segments.length-1));
      segments[selectedPeriod].focus({preventScroll:true});
    };
    function setPrecision(index) {
      if (precision !== index) {
        if(precision===3) {
          normalizeTime(0);normalizeTime(1);
          selectPeriod(periodIndex(h));
        }
        if(index===3 && periodIndex(h)!==selectedPeriod){
          h=[9,14,19][selectedPeriod];min=0;
          fields[0].value=pad(h);fields[1].value='00';
          normalizeTime(0);normalizeTime(1);
        }
        precision = index;
        paint();
      }
      settle(index);
    }
    function follow(event) {
      if (!drag || event.pointerId !== drag.id) return;
      const p = local(event);
      const s = step(), delta = p.x - drag.x;
      if (p.x === drag.last && p.y === drag.lastY) return;
      drag.inside = p.y >= -20 && p.y <= track.clientHeight + 20 &&
        p.x >= -24 && p.x <= track.clientWidth + 24;
      if (!drag.moved && Math.abs(delta) < 2 && drag.inside) return;
      drag.moved = true;
      lensFlight?.cancel();
      // Preserve the initial grab point, then pull the lens under the pointer
      // as it leaves the original segment. An edge grab still reaches every mode.
      const grab = drag.x - 2 - (drag.start + .5) * s;
      const raw = p.x - 2 - s/2 - grab * Math.exp(-Math.abs(delta) / 36);
      const base = clamp(raw, 0, (modes.length - 1) * s);
      const x = base + 6 * Math.tanh((raw - base) / 35);
      const speed = (p.x - drag.last) / Math.max(8, event.timeStamp - drag.time);
      drag.last = p.x;
      drag.lastY = p.y;
      drag.time = event.timeStamp;
      drag.index = drag.inside ? Math.round(base / s) : precision;
      light(drag.index);
      const pull = Math.min(1, Math.abs(speed) * .38 + Math.abs(base / s - drag.index) * .84);
      if (reduced.matches || !drag.inside) {
        lens.style.transform = pose(drag.index * s);
        return;
      }
      // The lens relaxes even if the pointer stops before the gesture ends.
      lens.style.transform = pose(x, 1.045, 1.16);
      lensFlight = lens.animate([
        {transform:pose(x, 1.045 + pull * .15, 1.19 - pull * .09)},
        {transform:lens.style.transform}
      ],{duration:165,easing:'cubic-bezier(.24,.62,.38,1)'});
    }
    function release(event, cancel) {
      if (!drag || event.pointerId !== drag.id) return;
      if (!cancel) follow(event);
      const index = cancel ? precision : drag.index;
      drag = null;
      track.classList.remove('mdp-held');
      setPrecision(index);
    }
    track.onpointerdown = event => {
      if (event.button !== 0 || drag) return;
      const p = local(event);
      const index = clamp(Math.floor((p.x - 2) / step()), 0, modes.length-1);
      drag = { id:event.pointerId, start:index, index, x:p.x, last:p.x, lastY:p.y, time:event.timeStamp, inside:true };
      blockClick = true;
      track.classList.add('mdp-held');
      if (event.isTrusted) track.setPointerCapture(event.pointerId);
      settle(index, true);
    };
    track.onpointermove = follow;
    track.onpointerup = event => release(event, false);
    track.onpointercancel = track.onlostpointercapture = event => release(event, true);
    track.addEventListener('click', event => {
      if (blockClick && event.detail !== 0) event.stopPropagation();
      blockClick = false;
    }, true);
    track.onkeydown = event => {
      const i = Array.from(modes).indexOf(event.target);
      const index = { ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:modes.length-1 }[event.key];
      if (index === undefined || drag) return;
      event.preventDefault();
      const choice = clamp(index, 0, modes.length-1);
      setPrecision(choice);
      modes[choice].focus({preventScroll:true});
    };

    function normalizeTime(index) {
      const input = fields[index];
      const max = index ? 59 : 23;
      const value = input.value === '' ? (index ? min : h) : Math.min(max, Number(input.value));
      if (index) min = value;
      else h = value;
      input.value = pad(value);
      input.setAttribute('aria-valuenow', value);
    }

    fields.forEach((input, index) => {
      input.value = pad(index ? min : h);
      normalizeTime(index);
      input.onfocus = input.onclick = () => input.select();
      input.onblur = () => normalizeTime(index);
      input.oninput = () => {
        input.value = input.value.replace(/[^0-9]/g, '').slice(0, 2);
        if (input.value.length === 2) {
          normalizeTime(index);
          if (!index) fields[1].focus();
        }
      };
      input.onkeydown = event => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault();
          const limit = index ? 60 : 24;
          const delta = event.key === 'ArrowUp' ? 1 : -1;
          input.value = (Number(input.value) + delta + limit) % limit;
          normalizeTime(index);
          input.select();
        } else if (!index && event.key === ':') {
          event.preventDefault();
          fields[1].focus();
        }
      };
    });

    function moveMarker(active, page, monthOnly) {
      const x = active.offsetLeft, top = active.offsetTop;
      const w = active.offsetWidth, h = active.offsetHeight;
      const old = getComputedStyle(marker).transform;
      const from = new DOMMatrixReadOnly(old === 'none' ? undefined : old);
      const at = (left, y, size) => 'translate3d(' + left + 'px,' + y + 'px,0) scale(' + size + ')';
      marker.getAnimations().forEach(item => item.cancel());
      Object.assign(marker.style, {width:w+'px',height:h+'px',transform:at(x,top,1)});
      marker.classList.toggle('mdp-marker-month', monthOnly);
      if (previous && !reduced.matches) {
        if (previous.page !== page || previous.monthOnly !== monthOnly) {
          const direction = previous.monthOnly !== monthOnly ? 0 : Math.sign(page - previous.page);
          for (const element of [calendar, find('.mdp-heading strong')]) {
            element.getAnimations().forEach(item => item.cancel());
            const shift = direction * (element === calendar ? 22 : 10);
            element.animate([
              {opacity:.15,transform:pose(shift, direction ? 1 : .91, direction ? 1 : .91)},
              {opacity:1,transform:pose(0)}
            ], {duration:240,easing:'cubic-bezier(.16,.78,.23,1)'});
          }
        } else {
          const dx = x-from.e, dy = top-from.f;
          const nearby = Math.hypot(dx,dy) < (monthOnly ? 100 : 69);
          const start = nearby ? 1 : .12;
          marker.animate([
            {transform:at(x-dx*start,top-dy*start,nearby ? .95 : .47),opacity:nearby ? 1 : .13},
            {transform:at(x+dx*start*.034,top+dy*start*.034,1.09),opacity:1,offset:.59},
            {transform:at(x,top,1),opacity:1}
          ],{duration:260,easing:'cubic-bezier(.25,.65,.35,1)'});
          if (nearby && (dx || dy)) active.animate([{color:'#1c1c1e'},{color:'#fff'}],{duration:85});
        }
      }
      previous = {page,monthOnly};
    }

    function paint(focus = false) {
      const monthOnly = precision === 0;
      modes.forEach((button, i) => button.setAttribute('aria-pressed', i === precision));
      if (!previous) settle(precision);
      find('.mdp-heading strong').textContent = monthOnly ? y + '年' : dateLabel(y, m);
      prev.setAttribute('aria-label', monthOnly ? '上一年' : '上个月');
      next.setAttribute('aria-label', monthOnly ? '下一年' : '下个月');
      prev.disabled = y === 1 && (monthOnly || m === 1);
      next.disabled = y === 9999 && (monthOnly || m === 12);
      find('.mdp-week').hidden = monthOnly;
      find('.mdp-time').hidden = precision !== 3;
      periods.hidden = precision !== 2;
      selectPeriod(selectedPeriod);
      quick[0].textContent = monthOnly ? '本月' : '今天';
      quick[1].textContent = monthOnly ? '下月' : '明天';
      grid.classList.toggle('mdp-months', monthOnly);
      grid.setAttribute('aria-label', monthOnly ? '选择月份' : '选择日期');

      const offset = monthOnly ? 0 : (calendarDate(y, m, 1).getUTCDay() + 6) % 7;
      const fragment = document.createDocumentFragment();
      const count = monthOnly ? 12 : daysIn(y, m);
      for (let i = 1; i <= count; i++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.index = i;
        button.textContent = monthOnly ? i + '月' : i;
        button.setAttribute('aria-label', monthOnly ? dateLabel(y, i) : dateLabel(y, m, i));
        const active = i === (monthOnly ? m : d);
        const current = y === today.year && (monthOnly ? i === today.month : m === today.month && i === today.day);
        button.setAttribute('aria-pressed', active);
        if (current) button.setAttribute('aria-current', 'date');
        button.tabIndex = active ? 0 : -1;
        if (i === 1) button.style.gridColumnStart = offset + 1;
        fragment.append(button);
      }
      grid.replaceChildren(fragment);
      const active = grid.querySelector('[aria-pressed=true]');
      moveMarker(active, monthOnly ? y : y*12 + m, monthOnly);
      if (focus) active.focus({ preventScroll: true });
    }

    function choose(date, focus = false) {
      const year = date.getUTCFullYear();
      if (year < 1 || year > 9999) return;
      y = year;
      m = date.getUTCMonth() + 1;
      d = date.getUTCDate();
      paint(focus);
    }

    function shiftMonths(amount, focus = false) {
      choose(calendarDate(y, m + amount, Math.min(d, daysIn(y, m + amount))), focus);
    }

    modes.forEach((button, i) => {
      button.onclick = () => setPrecision(i);
    });
    prev.onclick = () => shiftMonths(precision ? -1 : -12);
    next.onclick = () => shiftMonths(precision ? 1 : 12);
    quick.forEach((button, i) => {
      button.onclick = () => choose(calendarDate(today.year, today.month + (precision ? 0 : i), precision ? today.day + i : 1));
    });
    grid.onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      const value = Number(button.dataset.index);
      if (!precision) shiftMonths(value - m, true);
      else choose(calendarDate(y, m, value), true);
    };

    grid.onkeydown = event => {
      const step = precision ? 7 : 3;
      const amount = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -step, ArrowDown: step }[event.key];
      if (amount) {
        event.preventDefault();
        if (precision) choose(calendarDate(y, m, d + amount), true);
        else shiftMonths(amount, true);
      } else if (event.key === 'PageUp' || event.key === 'PageDown') {
        event.preventDefault();
        shiftMonths((event.key === 'PageUp' ? -1 : 1) * (!precision || event.shiftKey ? 12 : 1), true);
      }
    };

    function accept() {
      normalizeTime(0);
      normalizeTime(1);
      let value = yearString(y) + '-' + pad(m);
      if (precision) value += '-' + pad(d);
      if (precision === 2) value += '@' + Mica.periods[selectedPeriod].key;
      if (precision === 3) value += 'T' + pad(h) + ':' + pad(min);
      onDone(value);
    }

    find('.mdp-reset').onclick = () => onDone('');
    find('.mdp-cancel').onclick = () => onCancel();
    find('.mdp-accept').onclick = accept;
    picker.addEventListener('keydown', event => {
      if (event.isComposing) return;
      if (drag) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') release({pointerId:drag.id}, true);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      } else if (event.key === 'Enter' && (event.metaKey || grid.contains(event.target) || event.target.tagName === 'INPUT')) {
        event.preventDefault();
        event.stopPropagation();
        accept();
      } else if (event.key === 'Tab') {
        const first = modes[0], last = find('.mdp-accept');
        if (event.shiftKey && event.target === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && event.target === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    paint(true);
  };
})();
