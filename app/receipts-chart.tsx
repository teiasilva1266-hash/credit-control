'use client';
import {useState} from 'react';
import {X,CalendarDays} from 'lucide-react';
import {today} from '../lib/credit';
import {money} from '../lib/reports';
import {monthlyReceived} from '../lib/payments';
import {dailyReceipts} from '../lib/daily-receipts';
export default function ReceiptsChart({payments}:{payments:any[]}){
 const [selected,setSelected]=useState<string|null>(null);
 const months=Array.from({length:12},(_,i)=>{const b=new Date(today()+'T12:00:00Z');b.setUTCDate(1);b.setUTCMonth(b.getUTCMonth()-11+i);const key=b.toISOString().slice(0,7);return {key,label:b.toLocaleDateString('pt-BR',{month:'short',timeZone:'UTC'}),name:b.toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}),value:monthlyReceived(payments,key)}});
 const max=Math.max(1,...months.map(m=>m.value)),current=months.find(m=>m.key===selected),days=current?dailyReceipts(payments,current.key):[],offset=current?new Date(current.key+'-01T12:00:00Z').getUTCDay():0;
 return <div className="receipts-explorer"><p className="receipts-hint">Passe o mouse, clique ou toque em um mês para ver os recebimentos de cada dia.</p><div className="chart">{months.map(m=><button type="button" className={'chart-column receipt-month'+(selected===m.key?' selected':'')} key={m.key} onMouseEnter={()=>setSelected(m.key)} onFocus={()=>setSelected(m.key)} onClick={()=>setSelected(m.key)} aria-label={`${m.name}: ${money(m.value)}. Ver por dia.`} aria-pressed={selected===m.key} aria-controls="daily-receipts"><small>{m.value?money(m.value):''}</small><div className="bar-track"><div style={{height:Math.max(1,m.value/max*100)+'%'}}/></div><span>{m.label}</span></button>)}</div>
 {current&&<section id="daily-receipts" className="daily-receipts"><header><div><h3><CalendarDays size={17}/>Recebido em {current.name}</h3><p>Total no mês: <strong>{money(current.value)}</strong></p></div><button type="button" className="icon-button" aria-label="Fechar detalhamento diário" onClick={()=>setSelected(null)}><X size={18}/></button></header><div className="receipt-days">{['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(d=><span className="receipt-weekday" key={d}>{d}</span>)}{Array.from({length:offset},(_,i)=><div key={'blank'+i} aria-hidden="true"/>)}{days.map(d=><div key={d.date} className={'receipt-day'+(d.total>0?' received':'')} title={`${d.day}/${current.key.slice(5)}/${current.key.slice(0,4)}: ${money(d.total)} · ${d.count} recebimento(s)`}><span>{String(d.day).padStart(2,'0')}</span><b>{money(d.total)}</b><small>{d.count?`${d.count} recebimento${d.count>1?'s':''}`:'—'}</small></div>)}</div><p className="receipts-hint">Valores pela data do pagamento registrado. Dias sem recebimentos aparecem com R$ 0,00.</p></section>}
 </div>;
}
