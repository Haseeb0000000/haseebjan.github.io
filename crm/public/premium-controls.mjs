import {displayDate,parseDate,validISO,monthCells,shiftCalendarMonth,withinBounds,localToday,monthISO} from './control-domain.mjs';
const selector='select:not([multiple]):not([size]),input[type="date"],input[type="month"]';
const icons={chevron:'M6 9l6 6 6-6',calendar:'M7 2v4M17 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z',left:'M15 18l-6-6 6-6',right:'M9 18l6-6-6-6',check:'M5 12l4 4L19 6',search:'M21 21l-4.4-4.4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0',close:'M6 6l12 12M18 6L6 18'};
const icon=name=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','18');svg.setAttribute('height','18');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',icons[name]);svg.append(p);return svg;};
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(cls,text,action)=>{const b=node('button',cls,text);b.type='button';b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();action?.(e);});return b;};
const records=new WeakMap();let current=null,serial=0,started=false;
const isSelect=s=>s.tagName==='SELECT';
function accessibleName(s){
 const direct=s.getAttribute('aria-label');if(direct)return direct;
 const labelled=s.getAttribute('aria-labelledby');if(labelled){const text=labelled.split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ').trim();if(text)return text;}
 for(const label of s.labels||[]){const copy=label.cloneNode(true);copy.querySelectorAll('select,input,.hh-field-control,button,.sr-only').forEach(x=>x.remove());const text=copy.textContent.trim();if(text)return text;}
 return (s.name||s.id|| (isSelect(s)?'Option':'Date')).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[-_]/g,' ');
}
function sync(s){
 const r=records.get(s);if(!r)return;
 const select=isSelect(s),value=select?s.selectedOptions[0]?.textContent.trim()||'Select an option':displayDate(s.value,s.type==='month')||(s.type==='month'?'MM/YYYY':'DD/MM/YYYY');
 if(r.value.textContent!==value)r.value.textContent=value;
 if(r.trigger.disabled!==s.disabled)r.trigger.disabled=s.disabled;
 r.trigger.setAttribute('aria-disabled',String(s.disabled));r.trigger.setAttribute('aria-required',String(s.required));
 const label=accessibleName(s);r.trigger.setAttribute('aria-label',label+': '+value);r.trigger.title=select?value:'Choose '+label.toLowerCase();
 r.trigger.classList.toggle('hh-field-placeholder',!s.value&&!select);
 if(s.validity.valid){r.trigger.removeAttribute('aria-invalid');r.error.hidden=true;}
}
function enhance(s){
 if(records.has(s)){sync(s);return;}
 // Keep the original native element as form state only. All interaction is through the
 // branded control, preserving existing selectors, validity, names and change handlers.
 s.classList.add('hh-native-state');s.tabIndex=-1;s.setAttribute('aria-hidden','true');
 const wrap=node('span','hh-field-control'),trigger=button('hh-trigger',undefined,()=>open(s)),value=node('span','hh-trigger-value'),error=node('span','hh-field-error');
 error.hidden=true;error.id='hh-control-error-'+(++serial);error.setAttribute('role','alert');
 trigger.setAttribute('aria-haspopup',isSelect(s)?'listbox':'dialog');trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-describedby',error.id);
 if(isSelect(s))trigger.setAttribute('role','combobox');
 trigger.append(value,icon(isSelect(s)?'chevron':'calendar'));wrap.append(trigger,error);s.after(wrap);
 records.set(s,{wrap,trigger,value,error});sync(s);
 trigger.addEventListener('keydown',e=>{if(['ArrowDown','ArrowUp','Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();open(s,e.key);}});
}
function scan(){
 document.querySelectorAll('#app '+selector.replaceAll(',',',#app ')+',#editor '+selector.replaceAll(',',',#editor ')).forEach(enhance);
 if(current&&(!current.source.isConnected||current.source.disabled||current.source.closest('dialog')&&!current.source.closest('dialog').open))close(false);
}
function close(restore=true){
 if(!current)return;const c=current;current=null;c.popup.remove();c.trigger.setAttribute('aria-expanded','false');c.trigger.removeAttribute('aria-controls');c.trigger.removeAttribute('aria-activedescendant');
 if(restore&&c.trigger.isConnected&&!c.trigger.disabled)c.trigger.focus({preventScroll:true});
}
function commit(s,value){
 if(s.disabled)return;const old=s.value;close(false);s.value=value;sync(s);
 const r=records.get(s);if(r?.trigger.isConnected)r.trigger.focus({preventScroll:true});
 if(old!==s.value){s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}));}
}
function position(){
 if(!current)return;const {popup,trigger}=current;if(!trigger.isConnected){close(false);return;}
 const a=trigger.getBoundingClientRect(),w=window.visualViewport?.width||innerWidth,h=window.visualViewport?.height||innerHeight;
 if(a.bottom<0||a.top>h||a.right<0||a.left>w){close(false);return;}
 const width=Math.max(0,Math.min(w-24,Math.max(a.width,current.kind==='select'?160:334)));
 popup.style.width=width+'px';popup.style.maxHeight=Math.max(0,Math.min(420,h-24))+'px';popup.style.left=Math.max(12,Math.min(a.left,w-width-12))+'px';
 const want=popup.offsetHeight,below=Math.max(0,h-a.bottom-18),above=Math.max(0,a.top-18),down=below>=want||below>=above;
 popup.style.maxHeight=Math.min(420,down?below:above)+'px';
 popup.style.top=(down?a.bottom+6:a.top-6-popup.offsetHeight)+'px';
 popup.dataset.placement=down?'below':'above';
}
function open(s,initialKey){
 if(s.disabled)return;if(current?.source===s){close();return;}close(false);sync(s);
 const r=records.get(s),kind=isSelect(s)?'select':s.type,popup=node('div','hh-popover hh-'+kind+'-popover');
 popup.id='hh-popup-'+(++serial);popup.setAttribute('aria-label',accessibleName(s));popup.setAttribute('role',kind==='select'?'presentation':'dialog');
 // A dialog is in the browser top layer; keep its popup within that same layer.
 const host=s.closest('dialog')||document.body;host.append(popup);r.trigger.setAttribute('aria-expanded','true');r.trigger.setAttribute('aria-controls',popup.id);
 current={source:s,trigger:r.trigger,popup,kind};if(kind==='select')renderSelect(current,initialKey);else renderCalendar(current);
 position();
}
function renderSelect(c,initialKey){
 const s=c.source,p=c.popup,options=Array.from(s.options);let visible=[],active=0;
 const list=node('div','hh-option-list');list.id=p.id+'-list';list.setAttribute('role','listbox');list.setAttribute('aria-label',accessibleName(s));c.trigger.setAttribute('aria-controls',list.id);
 const search=(options.length>7||s.hasAttribute('data-supplier-preset')||s.hasAttribute('data-staff-select'))?node('input','hh-option-search'):null;
 function show(query=''){
  const term=query.toLowerCase().trim();visible=options.filter(o=>!o.hidden&&o.textContent.toLowerCase().includes(term));
  list.replaceChildren();const selected=visible.findIndex(o=>o.selected&&!o.disabled);active=selected<0?visible.findIndex(o=>!o.disabled):selected;
  if(!visible.length)list.append(node('div','hh-no-options','No matching options'));
  for(const [i,o] of visible.entries()){
   const b=button('hh-option',undefined,()=>commit(s,o.value));b.id=list.id+'-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected',String(o.selected));b.tabIndex=-1;b.disabled=o.disabled||o.parentElement?.disabled===true;
   b.append(node('span','hh-option-text',o.textContent.trim()));if(o.selected)b.append(icon('check'));list.append(b);
  }
  highlight(false);position();
 }
 function highlight(scroll=true){const items=[...list.querySelectorAll('.hh-option')];items.forEach((x,i)=>x.classList.toggle('hh-option-active',i===active));if(items[active]){c.trigger.setAttribute('aria-activedescendant',items[active].id);if(search)search.setAttribute('aria-activedescendant',items[active].id);if(scroll)items[active].scrollIntoView({block:'nearest'});}}
 function move(delta){const items=[...list.querySelectorAll('.hh-option')];if(!items.length)return;for(let i=0;i<items.length;i++){active=(active+delta+items.length)%items.length;if(!items[active].disabled)break;}highlight();}
 function key(e){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();move(e.key==='ArrowDown'?1:-1);}else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();const option=visible[active];if(option&&!option.disabled&&!option.parentElement?.disabled)commit(s,option.value);}else if((e.key==='Home'||e.key==='End')&&!search){e.preventDefault();e.stopPropagation();active=e.key==='Home'?-1:0;move(e.key==='Home'?1:-1);}else if(e.key.length===1&&!search){const i=visible.findIndex(o=>!o.disabled&&o.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()));if(i>=0){active=i;highlight();}}}
 if(search){search.type='search';search.autocomplete='off';search.placeholder='Search options';search.setAttribute('aria-label','Search options');search.setAttribute('role','combobox');search.setAttribute('aria-expanded','true');search.setAttribute('aria-controls',list.id);const box=node('div','hh-popover-search');box.append(icon('search'),search);p.append(box);search.addEventListener('input',()=>show(search.value));}
 p.append(list);show();c.key=key;
 if(search)search.focus({preventScroll:true});else{list.tabIndex=-1;list.focus({preventScroll:true});if(initialKey==='ArrowUp')move(-1);}
}
const monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
function renderCalendar(c){
 const s=c.source,p=c.popup,monthOnly=c.kind==='month',today=localToday(),selected=s.value;
 let display=validISO(selected,monthOnly)?selected.slice(0,7):today.slice(0,7),focusDate=selected||today,mode=monthOnly?'months':'days';
 const head=node('div','hh-calendar-header'),heading=button('hh-calendar-heading','',()=>{mode=mode==='days'?'months':monthOnly?'years':'days';paint();});
 const nav=(direction,amount,label)=>{const b=button('hh-calendar-nav',undefined,()=>{display=shiftCalendarMonth(display,amount());paint();});b.append(icon(direction));b.setAttribute('aria-label',label);b.title=label;return b;};
 const prev=nav('left',()=>mode==='days'?-1:mode==='months'?-12:-144,'Previous period'),next=nav('right',()=>mode==='days'?1:mode==='months'?12:144,'Next period');
 head.append(prev,heading,next);
 const grid=node('div','hh-calendar-grid'),footer=node('div','hh-calendar-footer'),manual=node('input','hh-calendar-input');manual.type='text';manual.inputMode='numeric';manual.placeholder=monthOnly?'MM/YYYY':'DD/MM/YYYY';manual.value=displayDate(selected,monthOnly);manual.setAttribute('aria-label',monthOnly?'Enter month in MM/YYYY format':'Enter date in DD/MM/YYYY format');
 const message=node('div','hh-calendar-message');message.setAttribute('role','status');
 const apply=button('hh-calendar-apply','Apply',()=>{const value=parseDate(manual.value,monthOnly);if(!value||!withinBounds(value,s.min,s.max,monthOnly)){message.textContent='Enter a valid '+(monthOnly?'month':'date')+' within the allowed range.';manual.focus();return;}commit(s,value);});
 const inputRow=node('div','hh-calendar-manual');inputRow.append(manual,apply);
 const todayBtn=button('hh-calendar-today',monthOnly?'This month':'Today',()=>{const value=monthOnly?today.slice(0,7):today;if(withinBounds(value,s.min,s.max,monthOnly))commit(s,value);else{display=today.slice(0,7);paint();}});
 const clear=button('hh-calendar-clear','Clear',()=>commit(s,''));clear.disabled=s.required;
 footer.append(todayBtn,clear);p.append(head,grid,inputRow,message,footer);
 function paint(){
  const [year,month]=display.split('-').map(Number);grid.replaceChildren();grid.className='hh-calendar-grid hh-cal-'+mode;
  heading.textContent=mode==='days'?monthNames[month-1]+' '+year:mode==='months'?String(year):Math.floor((year-1)/12)*12+1+' – '+Math.min(9999,Math.floor((year-1)/12)*12+12);
  if(mode==='days'){
   for(const d of ['Mo','Tu','We','Th','Fr','Sa','Su'])grid.append(node('span','hh-weekday',d));
   for(const day of monthCells(display)){
    const b=button('hh-date-day',String(day.day),()=>commit(s,day.iso));b.dataset.hhDate=day.iso;b.disabled=!withinBounds(day.iso,s.min,s.max,false);
    b.setAttribute('aria-label',displayDate(day.iso));if(day.iso===selected){b.classList.add('hh-date-selected');b.setAttribute('aria-pressed','true');}
    if(day.iso===today)b.classList.add('hh-date-today');if(!day.inMonth)b.classList.add('hh-date-outside');grid.append(b);
   }
  }else if(mode==='months'){
   monthNames.forEach((name,i)=>{const m=monthISO(year,i+1),b=button('hh-month-option',name.slice(0,3),()=>{if(monthOnly)commit(s,m);else{display=m;mode='days';paint();}});if(m===display)b.classList.add('hh-date-selected');if(monthOnly)b.disabled=!withinBounds(m,s.min,s.max,true);grid.append(b);});
  }else{
   const first=Math.floor((year-1)/12)*12+1;for(let y=first;y<Math.min(first+12,10000);y++){const b=button('hh-month-option',String(y),()=>{display=monthISO(y,month);mode='months';paint();});if(y===year)b.classList.add('hh-date-selected');grid.append(b);}
  }
  position();
 }
 manual.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();apply.click();}});
 c.key=e=>{if(e.target===manual)return;if(mode!=='days')return;const target=e.target.closest('[data-hh-date]');if(!target)return;const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];if(step){e.preventDefault();e.stopPropagation();const date=new Date(target.dataset.hhDate+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+step);const iso=date.toISOString().slice(0,10);if(withinBounds(iso,s.min,s.max,false)){display=iso.slice(0,7);paint();grid.querySelector('[data-hh-date="'+iso+'"]')?.focus({preventScroll:true});}}};
 paint();const pick=grid.querySelector('[data-hh-date="'+focusDate+'"]')||grid.querySelector('button:not(:disabled)');(pick&&!pick.disabled?pick:manual).focus({preventScroll:true});
}
export function installPremiumControls(){
 if(started)return;started=true;
 const observer=new MutationObserver(scan);for(const root of [document.querySelector('#app'),document.querySelector('#editor')])if(root)observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','min','max','required','selected','value','open']});
 document.addEventListener('change',e=>{if(records.has(e.target))sync(e.target);},true);
 document.addEventListener('focusin',e=>{const r=records.get(e.target);if(r&&!r.trigger.disabled)r.trigger.focus({preventScroll:true});},true);
 document.addEventListener('invalid',e=>{const r=records.get(e.target);if(!r)return;e.preventDefault();r.trigger.setAttribute('aria-invalid','true');r.error.textContent=e.target.validationMessage||'Please select a valid value.';r.error.hidden=false;r.trigger.focus();},true);
 document.addEventListener('pointerdown',e=>{if(current&&!current.popup.contains(e.target)&&!current.trigger.contains(e.target))close(false);},true);
 document.addEventListener('keydown',e=>{if(!current)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}if(e.key==='Tab'&&current.kind==='select'){close();return;}if(current.popup.contains(e.target)||current.trigger===e.target)current.key?.(e);},true);
 document.addEventListener('close',e=>{if(current&&e.target===current.source.closest('dialog'))close(false);},true);
 window.addEventListener('resize',position);document.addEventListener('scroll',e=>{if(current&&!current.popup.contains(e.target))position();},true);
 scan();
}
