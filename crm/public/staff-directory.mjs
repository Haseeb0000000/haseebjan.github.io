// Existing records retain the stored display name. Only active eligible people are offered for new assignments.
export function staffNames(members,module){return [...new Set((members||[]).filter(m=>m.modules?.includes(module)).map(m=>m.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b));}
export function staffSelect(members,module,value,e,attrs=''){
 const names=staffNames(members,module),current=String(value||'');
 return '<select data-staff-select '+attrs+'><option value="" '+(!current?'selected':'')+'>Unassigned</option>'+names.map(n=>'<option value="'+e(n)+'" '+(n===current?'selected':'')+'>'+e(n)+'</option>').join('')+(current&&!names.includes(current)?'<option value="'+e(current)+'" selected>'+e(current)+' (existing assignment)</option>':'')+(!names.length?'<option disabled>Employee list unavailable or no eligible members</option>':'')+'</select>';
}
