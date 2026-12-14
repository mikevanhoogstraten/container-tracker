import {exactVesselImo} from "./tracking-one-ais.ts";
const DAY=86400000;
const day=(t:number)=>new Date(t).toISOString().slice(0,10);
const norm=(s:unknown)=>typeof s==="string"?s.trim().replace(/\s+/g," ").toUpperCase():"";
const validPoint=(lat:number,lng:number)=>Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lng)&&Math.abs(lng)<=180&&(lat!==0||lng!==0);
export function readVesselRoute(payload:any,expectedName:string,imo:string,from:number,now:number){
 if(!["OK","PARTIAL_RESULT"].includes(payload?.statusCode)||String(payload?.vessel?.imo)!==imo||
  norm(payload.vessel?.name)!==norm(expectedName)||String(payload.query?.vesselIMONumber)!==imo||
  !Array.isArray(payload.positions)||payload.positions.length>2000)return null;
 const points=new Map<number,{lat:number;lng:number;at:string}>();
 for(const p of payload.positions){
  const at=p?.dateTime, t=typeof at==="string"&&/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(at)?Date.parse(at):NaN;
  const {lat,lng}=p?.coordinates??{};
  if(!Number.isFinite(t)||t<from||t>now+5*60000||!validPoint(lat,lng))continue;
  const prior=points.get(t);
  if(prior&&(prior.lat!==lat||prior.lng!==lng))return null;
  points.set(t,{lat,lng,at:new Date(t).toISOString()});
 }
 const sorted=[...points].sort(([a],[b])=>a-b).map(([,p])=>p);
 if(sorted.length<2)return null;
 return {imo,vessel:norm(payload.vessel.name),source:"Tracking One",partial:payload.statusCode==="PARTIAL_RESULT",points:sorted};
}
export async function fetchVesselRoute(ship:unknown,key:string,request:typeof fetch=fetch,outerSignal?:AbortSignal,now=Date.now()){
 const name=norm(ship);
 if(!key||name.length<3||name.length>120)return {route:null,state:"unavailable"};
 const timer=AbortSignal.timeout(14000);
 const signal=outerSignal?AbortSignal.any([timer,outerSignal]):timer;
 async function get(path:string,params:Record<string,string>){
  const url=new URL(path,"https://api.tracking.one");url.search=new URLSearchParams(params).toString();
  const r=await request(url,{headers:{Authorization:"Bearer "+key,Accept:"application/json"},redirect:"error",signal});
  return {status:r.status,payload:r.ok?await r.json():null};
 }
 try{
  const {status,payload}=await get("/v1/vessels/search",{vesselName:name,limit:"10"});
  if(status!==200)return {route:null,state:"unavailable"};
  const imo=exactVesselImo(payload,name);
  if(!imo)return {route:null,state:"no_match"};
  const startDate=day(now-13*DAY),endDate=day(now);
  const history=await get("/v1/vessels/position-history",{vesselIMONumber:imo,startDate,endDate,interval:"3h"});
  if(history.status!==200)return {route:null,state:"unavailable"};
  if(history.payload?.statusCode==="POSITION_NOT_FOUND")return {route:null,state:"no_data"};
  if(!["OK","PARTIAL_RESULT"].includes(history.payload?.statusCode))return {route:null,state:"unavailable"};
  const route=readVesselRoute(history.payload,name,imo,Date.parse(startDate),now);
  return route?{route,state:"route"}:{route:null,state:"no_data"};
 }catch{return {route:null,state:"unavailable"};}
}
