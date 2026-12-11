"""Refresh Chinese monthly commodity prices (AKShare, no paid API).
Spot: weekly sample from 100ppi, futures: daily dominant contract closes.
Each USD value uses the SAFE central parity on the observation date.
Run manually; does not publish or deploy anything.
"""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import akshare as ak
import pandas as pd

SYMBOLS = {'PET':'PR','PP':'PP','LLDPE':'L','PVC':'V','Propyleen':'PL'}

def aggregate(frame, value, fx):
    frame=frame.copy()
    frame['date']=pd.to_datetime(frame['date']).dt.normalize()
    frame['price']=pd.to_numeric(frame[value],errors='coerce')
    frame=frame.join(fx,on='date').dropna(subset=['price','fx'])
    frame=frame[(frame.price>0)&(frame.fx>0)]
    frame['usd']=frame.price/frame.fx
    return {str(month):{'cny':round(group.price.mean(),2),'usd':round(group.usd.mean(),2),'count':len(group),'last':group.date.max().strftime('%Y-%m-%d')} for month,group in frame.groupby(frame.date.dt.to_period('M'))}

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--end',default=datetime.now(ZoneInfo('Asia/Shanghai')).date().isoformat());parser.add_argument('--cached',action='store_true');args=parser.parse_args()
    end=pd.Timestamp(args.end);start=pd.Timestamp('2025-01-01')
    fxraw=pd.read_csv('/tmp/znp-FX-safe.csv') if args.cached else ak.fx_central_parity_safe()
    fxraw['date']=pd.to_datetime(fxraw['日期']);fx=fxraw.set_index('date')['美元'].astype(float).div(100).rename('fx')
    fx=fx.loc[start:end];assert fx.between(4,10).all() and len(fx)>200
    result={'asOf':args.end,'materials':{},'sources':{'spot':'https://www.100ppi.com/sf/','futures':'https://vip.stock.finance.sina.com.cn/quotes_service/view/qihuohangqing.html','fx':'https://www.safe.gov.cn/'}}
    futures={}
    for name,sym in SYMBOLS.items():
        d=pd.read_csv('/tmp/znp-futures-'+name+'.csv') if args.cached else ak.futures_main_sina(sym+'0',start.strftime('%Y%m%d'),end.strftime('%Y%m%d'))
        d=d.rename(columns={'日期':'date','收盘价':'close'});d['date']=pd.to_datetime(d.date);d=d[d.date.between(start,end)];futures[name]=d
        result['materials'][name]={'futures':aggregate(d,'close',fx),'spot':{}}
    # Use the final actual trading session of each calendar week, not a future date.
    dates=futures['PET'].date.sort_values().groupby(futures['PET'].date.dt.to_period('W')).max().tolist()
    def fetch(date):
        p=Path('/tmp/znp-spot-'+date.strftime('%Y%m%d')+'.csv')
        try:
            if args.cached and p.exists():d=pd.read_csv(p,dtype={'date':str})
            else:
                d=ak.futures_spot_price(date.strftime('%Y%m%d'),symbols=','.join(SYMBOLS.values()))
                if not d.empty:d.to_csv(p,index=False)
            if d.empty:return None
            d['date']=pd.to_datetime(d.date.astype(str),format='%Y%m%d',errors='coerce');d=d[d.date==date]
            return d
        except Exception as e:print(date.date(),str(e),flush=True);return None
    with ThreadPoolExecutor(max_workers=5) as pool: frames=[d for d in pool.map(fetch,dates) if d is not None and not d.empty]
    if frames:
        spots=pd.concat(frames,ignore_index=True)
        for name,sym in SYMBOLS.items():result['materials'][name]['spot']=aggregate(spots[spots.symbol==sym],'spot_price',fx)
    # Do not destroy a working data snapshot when a provider fails.
    for name,types in result['materials'].items():
        first='2025-07' if name=='Propyleen' else '2025-01'
        expected={str(m) for m in pd.period_range(first,end.to_period('M'),freq='M')}
        for kind,series in types.items():
            missing=expected-set(series)
            if missing:raise RuntimeError(f'{name} {kind}: missing {sorted(missing)}; existing snapshot preserved')
    target=Path(__file__).resolve().parents[1]/'src/plastic-months.json'
    temporary=target.with_suffix('.tmp');temporary.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');temporary.replace(target)
    print({k:{t:len(v) for t,v in val.items()} for k,val in result['materials'].items()})
if __name__=='__main__':main()
