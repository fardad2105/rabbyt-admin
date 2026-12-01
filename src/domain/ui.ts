export const esc=(v:unknown)=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(x=>x[0]??'').join('').toUpperCase();
export const pill=(label:string,kind='')=>`<span class="status-pill ${kind}">${esc(label)}</span>`;
export const heading=(eyebrow:string,title:string,description:string,actions='')=>`<div class="workspace-page-head"><div>${eyebrow?`<span class="eyebrow">${esc(eyebrow)}</span>`:''}<h1>${esc(title)}</h1><p>${esc(description)}</p></div>${actions?`<div class="actions">${actions}</div>`:''}</div>`;
export const optionList=(items:{id:string;name:string}[],selected='')=>items.map(x=>`<option value="${esc(x.id)}" ${x.id===selected?'selected':''}>${esc(x.name)}</option>`).join('');
export const dataTable=(headers:string[],rows:string[][],label:string)=>`<div class="table-wrap" tabindex="0" role="region" aria-label="${esc(label)}"><table role="table"><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const emptyState=(title:string,text:string,action='')=>`<div class="workspace-empty"><span class="empty-mark">◇</span><h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`;
export const modal=(id:string,title:string,body:string,eyebrow='WORKSPACE ACCESS')=>`<dialog id="${id}" class="workspace-dialog" aria-labelledby="${id}-title"><div class="dialog-heading"><span class="eyebrow">${esc(eyebrow)}</span><button type="button" class="link-button" data-action="cancel-dialog" aria-label="Close ${esc(title)}">Close</button></div><h2 id="${id}-title">${esc(title)}</h2>${body}</dialog>`;

interface SearchFieldOptions {label:string;placeholder:string;value:string;name?:string;className?:string;visibleLabel?:boolean}
export function searchField(p:SearchFieldOptions){
 const icon='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z M16 16l5 5"></path></svg>',input=`<input type="search" name="${esc(p.name??'q')}" value="${esc(p.value)}" placeholder="${esc(p.placeholder)}">`,classes=esc(p.className??'');
 return p.visibleLabel?`<label class="search-field ${classes}"><span>${esc(p.label)}</span><span class="search-control">${icon}${input}</span></label>`:`<label class="search-control ${classes}"><span class="sr-only">${esc(p.label)}</span>${icon}${input}</label>`;
}
