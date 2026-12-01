import type {ClientEvidence,CaptureContext} from './play-platform-types.ts';
export function networkFor(ip:string|null|undefined){
 if(!ip)return null;
 const parts=ip.split('.');if(parts.length===4&&parts.every(p=>/^\d{1,3}$/.test(p)&&Number(p)<=255))return parts.slice(0,3).join('.')+'.0/24';
 try{if(!ip.includes(':'))return null;const normalized=new URL('http://['+ip+']/').hostname.slice(1,-1),[left,right='']=normalized.split('::'),l=left?left.split(':'):[],r=right?right.split(':'):[],all=normalized.includes('::')?[...l,...Array(8-l.length-r.length).fill('0'),...r]:l;return all.slice(0,3).map(x=>parseInt(x,16).toString(16)).join(':')+'::/48';}catch{return null;}
}
export function captureClient(context:CaptureContext,enabled:boolean):ClientEvidence|null{
 if(!enabled||!context.client)return null;
 const v=context.client,clean=(x:unknown,max=200)=>typeof x==='string'&&x.trim()?x.trim().slice(0,max):null,ip=networkFor(v.ip)?v.ip!:null;
 const os=['iOS','Android','Other','Unknown'].includes(v.os??'')?v.os!:'Unknown',device=['Mobile','Tablet','Desktop','Unknown'].includes(v.device??'')?v.device!:'Unknown';
 return {capturedAt:context.at,ip,network:networkFor(ip),userAgent:clean(v.userAgent,1000),browser:clean(v.browser),os,device,app:clean(v.app),model:os==='iOS'?null:clean(v.model),platformVersion:clean(v.platformVersion),city:clean(v.city,80),citySource:v.city&&['reported','derived'].includes(v.citySource??'')?v.citySource!:null,retainUntil:new Date(Date.parse(context.at)+90*86400000).toISOString()};
}
export function redactClient(e:ClientEvidence|null,at:string,diagnostics=false){if(!e)return null;const retained=Date.parse(at)<Date.parse(e.retainUntil);return {capturedAt:e.capturedAt,os:e.os,device:e.device,app:e.app,browser:e.browser,model:e.model,platformVersion:e.platformVersion,city:e.city,citySource:e.citySource,...(diagnostics?{network:e.network,ip:retained&&e.ip?e.network:'Not retained',userAgent:retained?e.userAgent:null,retainUntil:e.retainUntil}:{})};}
