const aliases = {
  MSC:'MSC', MEDITERRANEANSHIPPINGCOMPANY:'MSC',
  MAERSK:'MAERSK', MAERSKLINE:'MAERSK',
  CMACGM:'CMACGM', HAPAGLLOYD:'HAPAG', HAPAG:'HAPAG',
  OOCL:'OOCL', ORIENTOVERSEASCONTAINERLINE:'OOCL',
  COSCO:'COSCO', COSCOSHIPPING:'COSCO', COSCOSHIPPINGLINES:'COSCO',
  EVERGREEN:'EVERGREEN', EVERGREENMARINE:'EVERGREEN', EVERGREENLINE:'EVERGREEN',
  ONE:'ONE', OCEANNETWORKEXPRESS:'ONE', ONEOCEANNETWORKEXPRESS:'ONE',
  YANGMING:'YANGMING', YANGMINGMARINETRANSPORT:'YANGMING',
  HMM:'HMM', HYUNDAIMERCHANTMARINE:'HMM',
  ZIM:'ZIM', ZIMINTEGRATEDSHIPPINGSERVICES:'ZIM',
  PIL:'PIL', PACIFICINTERNATIONALLINES:'PIL',
  WANHAI:'WANHAI', WANHAILINES:'WANHAI',
  SCI:'SCIU', SHIPPINGCORPORATIONOFINDIA:'SCIU'
};
const known=(o,k)=>Object.hasOwn(o,k)?o[k]:null;
const normalize=name=>String(name||'').normalize('NFKD').toUpperCase().replace(/[^A-Z0-9]/g,'');

// A container owner prefix is only a suggestion; do not brand from it.
export function carrierBrand(container, names, scacs){
  const tracking=container.tracking_snapshot;
  const manual=container.carrier_override?.trim();
  const scac=tracking?.carrier_code?.trim().toUpperCase();
  if(manual){
    const canonical=known(scacs,manual.replace(/^SCAC:/i,'').toUpperCase())||manual;
    return {key:canonical==='SCAC:SCIU'?'SCIU':canonical,name:known(names,canonical)||known(names,manual)||manual.replace(/^SCAC:/i,'')};
  }
  const exact=known(scacs,scac||'');
  const label=tracking?.carrier?.trim();
  if(exact)return {key:exact==='SCAC:SCIU'?'SCIU':exact,name:known(names,exact)||label||scac};
  if(label){
    const recognized=known(aliases,normalize(label));
    return {key:recognized,name:label};
  }
  if(scac)return {key:null,name:known(names,'SCAC:'+scac)||scac};
  return null;
}
