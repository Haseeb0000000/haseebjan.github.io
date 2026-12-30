import {extraDemo} from './features-demo.mjs';
import {today} from './domain.mjs';
const day=(n)=>{const d=new Date(today()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export function demoData(){return {...extraDemo(today()),accounting:[],
 enquiries:[
 {id:'sample-1',name:'Sample couple',phone:'',email:'',destination:'Kashmir',trip:'Winter honeymoon',start:day(30),travellers:2,budget:'₹30,000–₹45,000 per person',stage:'New',source:'Website',notes:'Private trip. Comfortable hotels with heating, relaxed days and a houseboat option.',createdAt:new Date().toISOString()},
 {id:'sample-2',name:'Sample family',phone:'',email:'',destination:'Kashmir',trip:'Family winter holiday',start:day(20),travellers:4,budget:'₹25,000 per person',stage:'Quote sent',source:'WhatsApp — entered manually',notes:'Two adults and two children. Ask children’s ages and preferred room sharing.',createdAt:new Date().toISOString()},
 {id:'sample-3',name:'Sample group',phone:'',email:'',destination:'Ladakh',trip:'Private group tour',start:day(120),travellers:6,budget:'To discuss',stage:'Contacted',source:'Referral',notes:'Interested in village visits and monasteries. Confirm flight dates and pace.',createdAt:new Date().toISOString()}],
 tasks:[{id:'task-1',enquiryId:'sample-2',title:'Follow up on the family quote',due:today(),done:false,notes:'Confirm children’s ages before revising hotel options.'},{id:'task-2',enquiryId:'sample-1',title:'Discuss dates and hotel preference',due:today(),done:false,notes:''}],
 quotes:[{id:'quote-1',enquiryId:'sample-2',title:'Kashmir family holiday · sample',status:'Sent',items:[{label:'Hotel stays — sample estimate',qty:5,rate:7000},{label:'Private vehicle — sample estimate',qty:6,rate:3500}],margin:15,tax:0,discount:0,notes:'Demonstration only. These are not verified hotel rates or a customer offer.'}],
 bookings:[],suppliers:[{id:'supplier-1',name:'Sample hotel option',type:'Hotel',location:'Srinagar',contact:'',rate:'',validUntil:'',verified:false,notes:'Add your actual supplier contact, room category, heating and winter rates.'}]
};}

