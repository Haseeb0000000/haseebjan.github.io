// Application-rendered confirmations and text prompts. They preserve the
// existing operation's consent gate without browser alert/confirm chrome.
let active=false;
function element(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function ask(message,{input=false,title=input?'Enter details':'Confirm action',confirmLabel=input?'Continue':'Confirm',multiline=false}={}){
 if(active)return Promise.resolve(input?null:false);active=true;
 return new Promise(resolve=>{
  const previous=document.activeElement,dialog=element('dialog','hh-message-dialog'),form=element('form','hh-message-form'),heading=element('h2','hh-message-title',title),description=element('p','hh-message-description',message),actions=element('div','hh-message-actions');
  heading.id='hh-message-title';description.id='hh-message-description';dialog.setAttribute('aria-labelledby',heading.id);dialog.setAttribute('aria-describedby',description.id);
  const cancel=element('button','secondary','Cancel'),accept=element('button','primary',confirmLabel);cancel.type='button';accept.type='submit';
  let field=null,done=false;function finish(value){if(done)return;done=true;active=false;dialog.close();dialog.remove();if(previous?.isConnected)previous.focus({preventScroll:true});resolve(value);}
  form.append(heading,description);
  if(input){field=element(multiline?'textarea':'input','hh-message-input');field.setAttribute('aria-label',title);field.required=true;field.maxLength=multiline?1200:200;if(multiline)field.rows=4;else field.type='text';form.append(field);}
  actions.append(cancel,accept);form.append(actions);dialog.append(form);document.body.append(dialog);
  dialog.addEventListener('click',e=>e.stopPropagation());dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(input?null:false);}});
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(input?null:false);});dialog.addEventListener('close',()=>finish(input?null:false));
  cancel.addEventListener('click',()=>finish(input?null:false));form.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();if(input&&!field.value.trim())return;finish(input?field.value.trim():true);});
  dialog.showModal();(field||cancel).focus({preventScroll:true});
 });
}
export const confirmAction=(message,options)=>ask(message,options);
export const requestText=(message,options)=>ask(message,{input:true,...options});
