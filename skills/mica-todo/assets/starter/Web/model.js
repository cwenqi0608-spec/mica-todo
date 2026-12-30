(() => {
  'use strict';
  const plain = (text, ink = 'black', bold = false) => ({text, ink, bold});
  const words = runs => runs.map(r => r.text).join('');
  const clone = o => JSON.parse(JSON.stringify(o));
  const initial = () => ({version:1, tasks:[], removed:[], prefs:{glass:62, pin:true, hideDone:false}, welcome:true});

  // All offsets share DOM Range's UTF-16 units, including mixed Chinese and English.
  function tidy(runs) {
    const out = [];
    for (let r of runs) {
      if (!r.text) continue;
      const last = out.at(-1);
      if (last && r.bold === last.bold && r.ink === last.ink) last.text += r.text;
      else out.push({...r});
    }
    return out;
  }
  function slice(runs, from, to = Infinity) {
    let index = 0, result = [];
    for (const r of runs) {
      let end = index + r.text.length;
      if (index < to && end > from)
        result.push({...r, text:r.text.slice(Math.max(0,from-index), to-index)});
      index = end;
    }
    return result;
  }
  function style(runs, a, b, key) {
    const chosen = slice(runs, a, b);
    const bold = !chosen.every(r => r.bold);
    for (const r of chosen) {
      if (key === 'bold') r.bold = bold;
      else r.ink = key;
    }
    return tidy([...slice(runs,0,a), ...chosen, ...slice(runs,b)]);
  }
  function trim(runs) {
    const s=words(runs);
    return tidy(slice(runs, s.length-s.trimStart().length, s.trimEnd().length));
  }
  const hkDate = (offset=0) => new Date(Date.now() + (8 + offset*24)*3600000).toISOString().slice(0,10);
  // Wall-clock ranges are labels. The boundary is used only for sorting.
  const periods = [
    {key:'morning',label:'上午',start:0},
    {key:'afternoon',label:'下午',start:12},
    {key:'evening',label:'晚上',start:18}
  ];
  const periodOf = due => due?.[10]==='@' ? periods.find(p=>p.key===due.slice(11)) : undefined;
  function dueKey(due) {
    if (!due) return '9999-99';
    if (due.length===7) return due+'-32';
    const period=periodOf(due);
    if(period) return due.slice(0,10)+'T'+String(period.start).padStart(2,'0');
    return due.length===10 ? due+'T24:00' : due;
  }
  function ordered(tasks,hide) {
    return tasks.filter(t=>!hide || !t.done).sort((a,b)=>dueKey(a.due).localeCompare(dueKey(b.due)));
  }
  function demo() {
    const next = new Date(hkDate().slice(0,7)+'-01T00:00:00Z');
    next.setUTCMonth(next.getUTCMonth()+1);
    return [
      {id:'a', due:hkDate()+'T14:30', runs:[plain('和 Mia 约一场 '),plain('Coffee Chat','blue',true)]},
      {id:'b', due:hkDate(1)+'T18:00', runs:[plain('提交设计笔试','red'),plain('，附上作品集')]},
      {id:'c', due:hkDate(3), runs:[plain('准备第二轮面试')]},
      {id:'d', due:next.toISOString().slice(0,7), runs:[plain('更新个人网站')],done:true}
    ];
  }
  // The inbox never executes content. A local edit wins over future source edits of that field.
  function receive(data, batch) {
    let added=0, updated=0, probe=false;
    for (const item of batch) {
      if (item.id === 'mica:probe') { data.probed = Date.now(); probe = true; continue; }
      const id = 'bot:'+item.id;
      if (data.removed.includes(id)) continue;
      let task=data.tasks.find(t=>t.id===id);
      if (task?.done) continue;
      if (task && task.stamp && (!item.updatedAt || task.stamp >= item.updatedAt)) continue;
      if (!task) {
        task={id, due:item.due, runs:[plain(item.title)]};
        data.tasks.push(task); added++;
      } else {
        const changeText = !task.textLocked && words(task.runs)!==item.title;
        const changeDue = !task.timeLocked && task.due!==item.due;
        if (changeText) task.runs = [plain(item.title)];
        if (changeDue) task.due = item.due;
        if (changeText || changeDue) updated++;
      }
      task.kind=item.kind || 'other';
      task.stamp=item.updatedAt || '';
      data.welcome=false;
      data.lastImport=Date.now();
    }
    return {added, updated, probe};
  }
  const api={periods,periodOf,plain,words,clone,initial,tidy,slice,style,trim,hkDate,ordered,demo,receive};
  if (typeof module==='object') module.exports=api;
  else window.Mica = api;
})();
