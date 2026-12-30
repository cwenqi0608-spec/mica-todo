(() => {
  'use strict';
  const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const {plain,words,clone,tidy,slice,style,trim,hkDate,ordered,initial,receive}=Mica;
  const fx=window.MicaMotion, palette=window.MicaPalette;
  const bridge=window.webkit?.messageHandlers?.desktop;
  const send=(type, args={})=>bridge?.postMessage({type,...args});
  const icons={
    edit:'<path d="m14.5 5.5 4 4M4 20l4.8-1L20 7.8a2.83 2.83 0 0 0-4-4L4.8 15Z"/>',
    trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1.3 14a1 1 0 0 0 1 1h9.4a1 1 0 0 0 1-1L19 6M10 10v7m4-7v7"/>',
    arrow:'<path d="M12 20V4m-7 7 7-7 7 7"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M3 10h18M8 3v4m8-4v4"/>',
    close:'<path d="m5 5 14 14M5 19 19 5"/>',
    next:'<path d="m9 5 7 7-7 7"/>',
    mail:'<rect x="2" y="4" width="20" height="16" rx="4"/><path d="m3 6 9 7 9-7"/>',
    done:'<path d="m5 12 4 4 10-10"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
  }
  const rows=$('#rows'),footer=$('footer'),wheel=$('#wheel'),dialog=$('#dialog'),modal=$('#modal'),scroll=$('#content');
  let data,examples=Mica.demo(),draft=null,choice=null,toastID,pending=null,loaded=false,animations=0;
  const list=()=>data.welcome?examples:data.tasks;
  const rowFor=id=>all('.row').find(row=>row.task.id===id);
  function notify(message,action,label='撤销',timeout=3300) {
    const toast=$('#toast');clearTimeout(toastID);
    toast.textContent=message;
    if(action) {
      const b=document.createElement('button');
      b.textContent=label;
      b.onclick=()=>{toast.hidden=true;action()};
      toast.append(b);
    }
    toast.hidden=false;
    if(timeout) toastID=setTimeout(()=>toast.hidden=true,timeout);
  }
  function save(tokens=[]) {
    if(bridge) send('save',{data,tokens});
    else try {localStorage.setItem('mica-v1',JSON.stringify(data))} catch {}
  }
  function glass() {
    const value=data.prefs.glass;
    document.documentElement.style.setProperty('--paper',String(.96-value*.0089));
    const slider=$('#glass');
    if(slider) {
      slider.value=value;
      $('#amount').textContent=value+'%';
    }
    send('appearance',data.prefs);
  }
  let heightFrame=0;
  function fit() {
    cancelAnimationFrame(heightFrame);
    heightFrame=requestAnimationFrame(()=>{
      const h=rows.querySelector('.empty') ? 185+footer.offsetHeight : rows.offsetHeight+footer.offsetHeight;
      // Native manual sizing still gives a sheet or a draft enough room.
      let minimum=draft?Math.max(164,$('.editing').offsetHeight+20+footer.offsetHeight):0;
      if(!modal.hidden) minimum=Math.max(minimum,dialog.scrollHeight+30);
      send('fit',{height:Math.ceil(h),minimum,panel:!modal.hidden});
    });
  }
  new ResizeObserver(fit).observe(rows);
  function dateMarkup(value) {
    if(!value) return icon('calendar')+'添加时间';
    const date=value.slice(0,10);
    const [year,m,d]=date.split('-').map(Number);
    const sameYear=year===Number(hkDate().slice(0,4));
    let name;
    if(!d) name=year+' 年 '+m+' 月';
    else if(date===hkDate()) name='今天';
    else if(date===hkDate(1)) name='明天';
    else {
      const day='日一二三四五六'[new Date(date+'T00:00:00Z').getUTCDay()];
      const full=(sameYear?'':year+' 年 ')+m+' 月 '+d+' 日'+'　周'+day;
      name='<span class="longDate">'+full+'</span><span class="shortDate">'+(sameYear?'':year+'/')+m+'/'+d+'</span>';
    }
    const time = Mica.periodOf(value)?.label || (/^T[0-9]{2}:[0-9]{2}$/.test(value.slice(10)) ? value.slice(11) : '');
    return name+(time?'<i class="point"></i>'+time:'');
  }
  function stamp(row) {
    const t=row.task, el=row.querySelector('.stamp');
    el.classList.toggle('nodate',!t.due && t!==draft);
    el.classList.toggle('tight',!!t.kind||t.due?.length>10);
    el.innerHTML=(t.kind?icon('mail'):'')+(!t.due && t!==draft?'时间待定':dateMarkup(t.due));
    const period=Mica.periodOf(t.due);
    const label=period ? t.due.slice(0,10)+' '+period.label : t.due?.replace('T',' ');
    el.title=(t.kind?'来自本机收件箱 · ':'')+(label?label+' · 香港时间 · 轻点修改':'设置时间');
  }
  function paint(el,runs) {
    el.replaceChildren();
    for(const r of runs) {
      const span=document.createElement('span');
      span.className=r.ink+(r.bold?' bold':'');
      span.textContent=r.text;
      el.append(span);
    }
  }
  function getRuns(el) {
    const result=[],walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) {
      const n=walker.currentNode,p=n.parentElement;
      result.push(plain(n.nodeValue,p.closest('.green')?'green':p.closest('.blue')?'blue':p.closest('.red')?'red':'black',!!p.closest('.bold,b,strong')));
    }
    return tidy(result);
  }
  function lines(row) {
    const el=row.querySelector('.words'),box=el.parentElement;
    box.querySelectorAll('.strike').forEach(x=>x.remove());
    if(!row.task.done && !row.classList.contains('reviving')) return;
    const base=box.getBoundingClientRect(),rects=[];
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) {
      const range=new Range();range.selectNodeContents(walker.currentNode);
      for(const r of range.getClientRects()) {
        if(r.width<.1) continue;
        const y=(r.top+r.bottom)/2-base.top,prev=rects.at(-1);
        if(prev && Math.abs(prev.y-y)<8) {prev.left=Math.min(prev.left,r.left);prev.right=Math.max(prev.right,r.right)}
        else rects.push({y,left:r.left,right:r.right});
      }
    }
    const span=Math.min(210,(rects.length-1)*82);
    const step=span/Math.max(1,rects.length-1);
    rects.forEach((r,i)=>{
      const line=document.createElement('i');line.className='strike';
      line.style.cssText='top:'+(r.y-.5)+'px;left:'+(r.left-base.left-1)+'px;width:'+(r.right-r.left+2)+'px;--draw:'+(row.task.done?305:211)+'ms;--wait:'+(row.task.done?i*step:span-i*step)+'ms';
      box.append(line);
    });
  }
  function toggle(row) {
    if(row.pending || draft) return;
    dismissWheel(true);fx.quiet();
    const t=row.task;
    t.done=!t.done;
    row.pending=true;animations++;
    row.classList.toggle('done',t.done);
    lines(row);
    row.classList.add(t.done?'finishing':'reviving');
    if(!t.done) lines(row);
    save();
    setTimeout(()=>{
      animations--;row.pending=false;
      row.classList.remove('finishing','reviving');
      lines(row);
      if(!draft && !animations && data.prefs.hideDone && modal.hidden) render();
      flush();
    },matchMedia('(prefers-reduced-motion: reduce)').matches?60:560);
  }
  function makeRow(task,editing=false) {
    const row=document.createElement('article');row.task=task;
    row.className='row'+(editing?' editing':task.done?' done':'');
    row.innerHTML='<div class="datelead"><button class="stamp"></button><div class="ops"></div></div><div class="titlewrap"><div class="words" tabindex="0"></div></div>';
    const el=row.querySelector('.words'),ops=row.querySelector('.ops');
    paint(el,task.runs);stamp(row);
    row.querySelector('.stamp').onclick=()=>setDate(row);
    if(editing) {
      el.contentEditable='true';
      el.spellcheck=false;
      el.role='textbox';el.setAttribute('aria-label','待办内容');el.dataset.placeholder='想完成什么？';
      if(task.id) {
        ops.innerHTML='<button class="del icon" title="删除" aria-label="删除">'+icon('trash')+'</button>';
        ops.firstChild.onclick=()=>removeTask(task.id);
      }
      const actions=document.createElement('div');actions.className='entry-controls';
      actions.innerHTML='<button class="cancel">取消</button><button class="send icon" title="保存 (↩)" aria-label="保存">'+icon('arrow')+'</button>';
      if(data.welcome&&task.id) {
        const note=document.createElement('span');
        note.className='entry-note';note.textContent='保存为我的待办';actions.prepend(note);
      }
      row.append(actions);
      actions.querySelector('.send').onclick=commit;
      actions.querySelector('.cancel').onclick=cancel;
      el.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain').replace(/[\r\n]+/g,' '))};
      el.onbeforeinput=e=>{if(['insertParagraph','insertLineBreak'].includes(e.inputType)&&!e.isComposing){e.preventDefault();commit()}};
      el.oninput=()=>{if(!el.textContent) el.replaceChildren(); actions.lastElementChild.disabled=!el.textContent.trim();dismissWheel(false);fit()};
      actions.lastElementChild.disabled=!el.textContent.trim();
      el.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();commit()}};
    } else {
      ops.innerHTML='<button class="icon" title="编辑待办" aria-label="编辑待办">'+icon('edit')+'</button>';
      ops.firstChild.onclick=()=>edit(task);
      el.title='双击划掉或恢复 · 划选文字调色';
      el.onmousedown=e=>{if(e.detail>1) e.preventDefault()};
      el.ondblclick=e=>{e.preventDefault();toggle(row)};
      el.oncontextmenu=e=>{e.preventDefault();edit(task)};
      el.onkeydown=e=>{
        if(e.key==='Enter'){e.preventDefault();edit(task)}
        if(e.code==='Space'){e.preventDefault();toggle(row)}
      };
    }
    return row;
  }
  function render(highlight) {
    dismissWheel(true);
    const before=fx.capture();
    let oldTop=scroll.scrollTop;
    rows.replaceChildren();footer.replaceChildren();footer.hidden=true;
    const items=ordered(list(),data.prefs.hideDone);
    if(draft&&!draft.id) rows.append(makeRow(draft,true));
    for (const t of items) {
      const row=draft?.id===t.id?makeRow(draft,true):makeRow(t);

      rows.append(row);
      if(t.done && t.id!==draft?.id) lines(row);
    }
    if(data.welcome) {
      footer.hidden=false;
      footer.innerHTML='<span class="demoTag"><b>示例</b>双击划掉 · 划选调色</span><button>退出示例 '+icon('next')+'</button>';
      footer.lastChild.querySelector('svg').setAttribute('width','12');
      footer.lastChild.onclick=()=>{if(draft){notify('请先保存或取消编辑');return}data.welcome=false;save();render()};
    } else if(data.prefs.hideDone && list().length>items.length) {
      footer.hidden=false;
      footer.innerHTML='<button>显示已完成的 '+(list().length-items.length)+' 项</button>';
      footer.firstChild.onclick=()=>{syncDraft();data.prefs.hideDone=false;save();render()};
    }
    if(!items.length&&!draft) {
      rows.innerHTML='<div class="empty"><span>'+(list().length?'都完成了，休息一下吧':'还没有待办')+'</span><button>＋　添加一件事</button></div>';
      rows.querySelector('button').onclick=()=>edit();
    }
    scroll.scrollTop=oldTop;scroll.classList.toggle("scrolled",scroll.scrollTop>6);fit();
    if(draft&&!draft.id) scroll.scrollTop=0;
    if(highlight) rowFor(highlight)?.scrollIntoView({block:'nearest',behavior:fx.limit.matches?'auto':'smooth'});
    fx.arrange(before,highlight);
    $('#add').setAttribute('aria-label',draft?'取消编辑':'新建待办');
    $('#add').title=draft?'取消编辑 (Esc)':'新建待办 (⌘N)';
  }
  function edit(t) {
    if(draft){$('.editing .words').focus();return}
    draft=t?clone(t):{id:'',runs:[],due:'',done:false};
    render();
    const el=$('.editing .words');el.focus({preventScroll:true});
    const r=new Range();r.selectNodeContents(el);r.collapse(false);
    getSelection().removeAllRanges();getSelection().addRange(r);
    if(!t) scroll.scrollTop=0;
    else $('.editing').scrollIntoView({block:'nearest'});
  }
  function syncDraft(){if(draft) draft.runs=getRuns($('.editing .words'))}
  function commit() {
    if(!draft) return;
    syncDraft();
    draft.runs=trim(draft.runs);
    const text=words(draft.runs);
    if(!text) {notify('写下待办内容后再保存');return}
    if(text.length>500){notify('待办最多 500 个字符');return}
    const copy=draft;draft=null;
    if(!copy.id||data.welcome){
      copy.done=false;
      data.welcome=false;
      copy.id='local:'+crypto.randomUUID();
      data.tasks.push(copy);
    } else {
      const existing=list().find(x=>x.id===copy.id);
      if(copy.kind && words(existing.runs)!==text) copy.textLocked=true;
      if(copy.kind && existing.due!==copy.due) copy.timeLocked=true;
      Object.assign(existing,copy);
    }
    save();render(copy.id);flush();
  }
  function cancel(){draft=null;render();flush()}
  function removeTask(id) {
    const current=list(),idx=current.findIndex(x=>x.id===id);
    if(idx<0) return;
    const [t]=current.splice(idx,1);draft=null;
    if(t.kind) data.removed.push(t.id);
    save();render();
    notify('已删除待办',()=>{
      syncDraft();current.splice(idx,0,t);
      data.removed=data.removed.filter(k=>k!==t.id);
      save();render(t.id);
    },'撤销',5600);
    flush();
  }
  function showModal(name,target) {
    dismissWheel(true);
    $('.sheet')?.releaseMotion?.();
    fx.openPanel(target||$('#settings'));
    modal.hidden=false;send('overlay',{open:true}); $('#pane').inert=true;
    dialog.replaceChildren();dialog.setAttribute('aria-label',name);
    dialog.scrollTop=0;
  }
  function closeModal() {
    $('#glass')?.dispatchEvent(new Event('cancel'));
    all('#dialog [role=switch]').forEach(b=>b.dispatchEvent(new Event('cancel')));
    $('.sheet')?.releaseMotion?.();
    fx.closePanel();
    modal.classList.remove('previewing');modal.hidden=true;send('overlay',{open:false});$('#pane').inert=false;dialog.replaceChildren();fit();
    if(draft) $('.editing .words')?.focus();
    flush();
  }
  function setDate(row) {
    const task=row.task;
    if(draft&&draft!==task){notify('请先保存正在编辑的待办');return}
    showModal('设置时间',row.querySelector('.stamp'));
    renderDatePicker(dialog,task.due,value=>{
      if(value!==task.due&&task.kind) task.timeLocked=true;
      task.due=value;stamp(row);
      if(task!==draft){save();render(task.id)}
      closeModal();
    },closeModal);
    fit();
  }
  let headroom=0;
  function clearObstructions(){
    all('.paletteOverlap').forEach(el=>el.classList.remove('paletteOverlap'));
  }
  function dismissWheel(clear) {
    if(headroom){rows.style.removeProperty('--headroom');headroom=0}
    clearObstructions();
    if(!wheel.hidden) {palette.close();send('overlay',{open:!modal.hidden})}
    $('#pane').classList.remove('styling');
    choice?.el.closest('.row')?.classList.remove('selected');
    wheel.hidden=true;choice=null;fit();
    if(clear) getSelection().removeAllRanges();
  }
  function selectionInfo() {
    const sel=getSelection();
    if(!sel.rangeCount||sel.isCollapsed||!sel.toString().trim()) return null;
    const r=sel.getRangeAt(0),host=n=>(n.nodeType===1?n:n.parentElement)?.closest('.words');
    const el=host(r.startContainer);
    if(!el||el!==host(r.endContainer)) return null;
    const offset=(n,k)=>{const range=new Range();range.selectNodeContents(el);range.setEnd(n,k);return range.toString().length};
    return {el,a:offset(r.startContainer,r.startOffset),b:offset(r.endContainer,r.endOffset),rect:r.getBoundingClientRect()};
  }
  function select(el,start,end) {
    let pos=0;
    const r=new Range(),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) {
      const n=walker.currentNode,last=pos+n.length;
      if(start>=pos && start<last) r.setStart(n,start-pos);
      if(end>pos && end<=last) {r.setEnd(n,end-pos);break}
      pos=last;
    }
    const s=getSelection();s.removeAllRanges();s.addRange(r);
  }
  function showWheel() {
    const info=selectionInfo();
    if(!info||!modal.hidden) {dismissWheel(false);return}
    const first=wheel.hidden;
    const {el,a,b}=info,chosen=slice(getRuns(el),a,b);
    const width=124,height=49,pad=6,minTop=height+pad+7;
    const pane=$('#pane');
    if(choice?.el!==el)choice?.el.closest('.row')?.classList.remove('selected');
    clearObstructions();
    pane.classList.add('styling');
    el.closest('.row').classList.add('selected');
    // At the top of a long list reveal the space just above the selection.
    // At the start of the list reserve only the missing inset, and restore it
    // on dismissal. A resize or a second formatting action reuses this inset.
    let rect=info.rect;
    if(rect.top<minTop && scroll.scrollTop>0){
      scroll.scrollTop=Math.max(0,scroll.scrollTop-Math.ceil(minTop-rect.top));
      rect=getSelection().getRangeAt(0).getBoundingClientRect();
    }
    const inset=Math.max(0,Math.ceil(minTop-rect.top+headroom));
    if(inset!==headroom){
      headroom=inset;
      rows.style.setProperty('--headroom',inset+'px');
      rect=getSelection().getRangeAt(0).getBoundingClientRect();
    }
    choice={...info,rect};
    const x=fx.clamp((rect.left+rect.right-width)/2,5,innerWidth-width-5);
    const y=Math.max(4,Math.floor(rect.top-height-pad));
    // Keep the wheel over the selected ink. Temporarily quiet only a directly
    // intersecting date or control, never shift the palette to the next column.
    for(const candidate of all('.stamp,#tools')){
      const r=candidate.getBoundingClientRect();
      if(y+height>r.top&&y<r.bottom&&x<r.right&&x+width>r.left)
        candidate.classList.add('paletteOverlap');
    }
    wheel.style.left=x+'px';wheel.style.top=y+'px';
    wheel.hidden=false;send('overlay',{open:true});fit();
    all('.dial button').forEach(button=>{
      const k=button.dataset.key;
      button.setAttribute('aria-pressed',String(chosen.every(r=>k==='bold'?r.bold:r.ink===k)));
    });
    palette.open(el,first,format);
  }
  function format(key) {
    const info=choice||selectionInfo();
    if(!info) return;
    const {el,a,b}=info,row=el.closest('.row');
    const runs=style(getRuns(el),a,b,key);
    row.task.runs=runs;paint(el,runs);
    if(row.task.kind)row.task.textLocked=true;
    if(row.task!==draft){save();lines(row)}
    if(row.task===draft)el.focus({preventScroll:true});
    select(el,a,b);showWheel();
  }

  document.addEventListener('mousedown',e=>{
    if(!wheel.hidden&&!wheel.contains(e.target)) dismissWheel(false);
  });
  document.addEventListener('mouseup',e=>{
    if(!modal.hidden||wheel.contains(e.target)||e.detail>1||e.button!==0||!e.target.closest?.('.words')&&getSelection().isCollapsed)return;
    showWheel();
  });
  document.addEventListener('keyup',e=>{if(e.key==='Shift'||e.shiftKey) showWheel()});
  function maskEdges() {
    scroll.classList.toggle('scrolled',scroll.scrollTop>6);
    scroll.classList.toggle('clipped',scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight>3);
  }
  new ResizeObserver(maskEdges).observe(scroll);
  new ResizeObserver(maskEdges).observe(rows);
  scroll.addEventListener('scroll',()=>{
    maskEdges();
    if(choice && Math.abs(choice.rect.top-(selectionInfo()?.rect.top??Infinity))>1) dismissWheel(false);
  });
  document.addEventListener('dragstart',e=>e.preventDefault());
  document.addEventListener('drop',e=>e.preventDefault());
  window.addEventListener('blur',()=>dismissWheel(false));
  let previousWidth=innerWidth;
  window.addEventListener('resize',()=>{
    if(previousWidth!==innerWidth){
      previousWidth=innerWidth;
      all('.row.done:not(.editing)').forEach(lines);
      fx.quiet();fit();
    }
    if(choice) showWheel();
  });

  function sheet(title,body) {
    showModal(title);
    dialog.innerHTML='<div class="sheet"><div class="mini"><h2>'+title+'</h2><button class="icon close" aria-label="关闭">'+icon('close')+'</button></div>'+body+'</div>';
    window.MicaSettings.bind($('.sheet'));
    $('.close').onclick=closeModal;
    $('.close').focus({preventScroll:true});fit();
  }
  function more() {
    sheet('外观与偏好',
      '<div class="glassTrack"><label class="pref" for="glass">玻璃透明度 <small id="amount"></small></label><input type="range" min="0" max="100" id="glass"></div>'+
      '<button class="pref" role="switch" id="pin">始终置顶<i class="switch"></i></button>'+
      '<button class="pref" role="switch" id="hideDone">隐藏已完成<i class="switch"></i></button>'+
      '<div class="sep"></div><button class="pref textbtn" id="help">使用技巧'+icon('next')+'</button>'+
      '<button class="pref textbtn" id="bot">本机收件箱'+icon('next')+'</button>'+
      '<div class="sep"></div><div class="mini" style="margin-bottom:0"><button class="link" id="hide">隐藏到菜单栏</button><button class="link" id="quit">退出 Mica</button></div>');
    glass();fx.slider($('#glass'),modal);
    $('#glass').oninput=e=>{data.prefs.glass=Number(e.target.value);glass()};
    $('#glass').onchange=()=>save();
    for(const k of ['pin','hideDone']) {
      const b=$('#'+k);
      b.setAttribute('aria-checked',data.prefs[k]);
      b.onclick=()=>{
        syncDraft();data.prefs[k]=!data.prefs[k];
        b.setAttribute('aria-checked',data.prefs[k]);save();
        if(k==='pin')glass();
        else {
          if(draft?.done) data.prefs.hideDone=false;
          b.setAttribute('aria-checked',data.prefs.hideDone);save();render();
          if(draft?.done)notify('请先结束对已完成项的编辑');
        }
      };
    }
    all('#dialog [role=switch]').forEach(window.MicaSwitch);
    $('#help').onclick=help;
    $('#bot').onclick=bot;
    $('#hide').onclick=()=>{closeModal();send('hide')};
    $('#quit').onclick=()=>{if(draft) {closeModal();notify('请先保存或取消编辑')}else send('quit')};
  }
  function help() {
    sheet('使用技巧',
      [['新建一条','⌘ N'],['设置月、日、时段或分钟','点任务上方的时间'],['完成或恢复','双击文字'],['调色或加粗','选字后悬停试色，点按应用'],['编辑或删除','右键点击任务'],['移动窗口','拖住窗口上缘'],['调整大小','拖右下角，双击恢复自动'],['收为悬浮球','点 − 或按 ⌘ M'],['移动网球','松手轻弹贴边，点一下展开'],['原地转球','双指滑动、滚轮或右键拖动'],['显示或隐藏','点菜单栏的笔']].map(([a,b])=>'<div class="shortcut"><b>'+a+'</b>'+b+'</div>').join('')+
      '<div class="sep"></div><p>清单按香港时间排序。只选月份的任务排在当月最后，没定时间的排在清单末尾。</p><button class="pref textbtn back">返回设置</button>');
    $('.back').onclick=more;
  }
  function bot() {
    const last=Math.max(data.lastImport||0,data.probed||0);
    sheet('本机收件箱',
      '<p>'+(last?(last===data.lastImport?'上次本机导入　':'上次测试文件　')+new Date(last).toLocaleString('zh-CN',{timeZone:'Asia/Hong_Kong'}):'尚未收到文件。Mica 不会主动读取邮箱。')+'</p>'+
      '<p>可让有本机写入权限的助手发送任务。先用测试文件确认接收，再开启自动添加。</p>'+
      '<button class="primary" id="copy">复制接入指令</button><div class="mini" style="margin:9px 0 0"><button class="link back">返回设置</button><button class="link folder">打开本机收件箱</button></div>');
    $('.back').onclick=more;
    $('#copy').onclick=()=>send('copy');
    $('.folder').onclick=()=>send('folder');
  }
  $('#settings').onclick=more;
  function collapse(){
    if(!modal.hidden)return;
    dismissWheel(false);fx.quiet();
    send('collapse');
  }
  $('#collapse').onmousedown=e=>e.preventDefault();
  $('#collapse').onclick=collapse;
  $('#add').onclick=()=>draft?cancel():edit();
  modal.onmousedown=e=>{if(e.target===modal)closeModal()};
  document.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229) return;
    if(e.key==='Escape'){
      if(!wheel.hidden)dismissWheel(true);
      else if(!modal.hidden)closeModal();
      else if(draft)cancel();
      else if(!getSelection().isCollapsed)getSelection().removeAllRanges();
      else send('hide');
      return;
    }
    if(!modal.hidden) {
      if(e.key==='Tab'&&$('.sheet')) {
        const focusable=all('.sheet button,.sheet input');
        if(e.target===(e.shiftKey?focusable[0]:focusable.at(-1))) {
          e.preventDefault();(e.shiftKey?focusable.at(-1):focusable[0]).focus();
        }
      }
      return;
    }
    if(e.metaKey||e.ctrlKey) {
      if(e.metaKey&&e.key.toLowerCase()==='m'){e.preventDefault();collapse()}
      if(e.metaKey&&e.key==='0'){e.preventDefault();send('autoSize')}
      if(e.key.toLowerCase()==='n'){e.preventDefault();edit()}
      if(e.key.toLowerCase()==='b'){e.preventDefault();format('bold')}
      if(e.key===','){e.preventDefault();more()}
    }
  };
  window.command=action=>{
    if(!loaded)return;
    if(action==='requestQuit'){
      if(draft) {closeModal();notify('请先保存或取消编辑')}
      else send('quit');
    }
    if(action==='new'){closeModal();edit()}
    if(action==='settings')more();
    if(action==='collapse')collapse();
    if(action==='expand'&&draft) $('.editing .words')?.focus({preventScroll:true});
    if(action==='hide'){dismissWheel(true);if(!modal.hidden)closeModal()}
  };
  function flush() {
    if(!pending || draft || choice || animations || (!modal.hidden && $('.mdp-picker'))) return;
    const batch=pending;pending=null;
    const result=receive(data,batch);
    save(batch.map(r=>r.token));
    if(result.added||result.updated) {
      render();notify('已添加 '+result.added+' 项，更新 '+result.updated+' 项');
    } else if(result.probe)notify('已收到本机测试文件');
  }
  window.importBatch=batch=>{
    const probes=batch.filter(item=>item.id==='mica:probe');
    if(probes.length){
      receive(data,probes);
      notify('已收到本机测试文件');
      if($('#copy'))bot();
    }
    pending=batch;
    flush();
  };
  window.report=(text,sticky=false)=>notify(text,null,'',sticky?0:3000);
  window.storageFailure=()=>{
    // A failed read is never a first launch. Keep example tasks and editing disabled.
    loaded=false;document.onkeydown=null;
    $('#tools').hidden=true;
    rows.innerHTML='<div class="empty" role="alert"><span>暂时无法读取本机清单，原文件已保留</span><button>重新载入</button></div>';
    rows.querySelector('button').onclick=()=>send('retry');
    fit();
  };
  window.boot=state=>{
    data=state||initial();loaded=true;
    glass();render();
    let day=hkDate();
    clearInterval(window.dayTimer);
    window.dayTimer=setInterval(()=>{
      if(day!==hkDate()){day=hkDate();all('.row').forEach(stamp)}
      flush();
    },2000);
  };
  if(!bridge) {
    let s;
    try{s=JSON.parse(localStorage.getItem('mica-v1'))}catch{}
    window.boot(s);
  } else send('ready');
})();
