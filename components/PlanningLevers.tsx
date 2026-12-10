"use client";
import { planningFields,planningMoney,type PlanningKey,type PlanningValues } from "@/lib/finance-planning";
export default function PlanningLevers({inputs,defaults,onChange,disabled}:{inputs:Record<PlanningKey,string>;defaults:PlanningValues;onChange:(key:PlanningKey,value:string)=>void;disabled:boolean}) {
  const render=(advanced:boolean)=>planningFields.filter(f=>!!f.advanced===advanced).map(field=>{
    const value=Number(inputs[field.key]),current=defaults[field.key];
    const max=Math.min(field.max,Math.max(field.sliderMax,current*2,Number.isFinite(value)?value:0));
    const min=field.unit==="%" && field.min<0 ? Math.min(-10,Number.isFinite(value)?value:0) : field.min;
    const format=(n:number)=>field.unit==="₹"?planningMoney(n):`${n.toLocaleString("en-IN",{maximumFractionDigits:2})}${field.unit==="%"?"%":" days"}`;
    return <div className="planning-lever" key={field.key}>
      <div className="planning-lever-label"><label htmlFor={`planning-number-${field.key}`}>{field.label}</label><span className="small muted">Current {format(current)}</span></div>
      <div className="planning-lever-input"><input aria-label={`${field.label} slider`} type="range" min={min} max={max} step={field.step} value={Number.isFinite(value)?value:current} onChange={event=>onChange(field.key,event.target.value)} disabled={disabled}/><div><input id={`planning-number-${field.key}`} aria-label={`${field.label} value`} type="number" min={field.min} max={field.max} step={field.key==="client_payment_days"?1:"any"} value={inputs[field.key]} onChange={event=>onChange(field.key,event.target.value)} disabled={disabled}/><span>{field.unit}</span></div></div>
      <p className="small muted">{field.help}</p>
    </div>;
  });
  return <section className="panel planning-controls" aria-label="What-if levers"><h2>Change the business</h2><p className="small muted">Start with today’s numbers. Move a slider or type a value; results update automatically.</p>{render(false)}<details><summary>Credit &amp; collection assumptions</summary>{render(true)}</details></section>;
}
