// Keep the shared enquiry easy to start, with preferences available on demand.
export function compactEnquiries(body){
 body=body.replace('Let’s plan<br><em>','Let’s plan<br> <em>');
 return body.replace(/<form class="enquiry-form"[\s\S]*?<\/form>/g,form=>{
  form=form.replace('name="name" autocomplete="name"','name="name" placeholder="Your full name" autocomplete="name"')
   .replace('name="phone" type="tel"','name="phone" placeholder="Your mobile number" type="tel"')
   .replace('name="email" type="email"','name="email" placeholder="you@example.com" type="email"');
  const start=form.indexOf('<div class="field full"><label for="',form.indexOf('name="date"'));
  const end=form.indexOf('</div><label class="consent">',start);
  if(start!==-1&&end!==-1){
   const preferences=form.slice(start,end);
   form=form.slice(0,start)+'</div><details class="enquiry-preferences"><summary>Add trip preferences <span>Optional</span></summary><div class="form-grid">'+preferences+'</div></details>'+form.slice(end+6);
  }
  return form;
 });
}
