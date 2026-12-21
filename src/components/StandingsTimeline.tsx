"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useLeagueConfig } from "@/components/LeagueProvider";
import * as d3 from "d3";
import type { BracketConfig, StandingsEntry, Transfer } from "@/lib/types";
import { JOURNEY_COLORS as colors, positionAt, weekSnapshot, type JourneyFacts } from "@/lib/journey";
import { identifyTeams, teamLabel } from "@/lib/identity";
import { useJsonData } from "@/hooks/useData";
import { mapTransfer } from "@/lib/transfers";
import { journeyEditorialStory } from "@/lib/journeyEditorial";
import { recordJourney, type JourneyRecording } from "@/lib/recordJourney";

type Props = { autoPlay?: boolean; compact?: boolean; facts?: JourneyFacts | null; factsLoading?: boolean; data: StandingsEntry[]; points: { name: string; gw: number; points: number }[]; brackets: BracketConfig[]; season: string };
export default function StandingsTimeline({ data, points, brackets, season, facts, factsLoading, autoPlay=false, compact=false }: Props) {
  const {data: config} = useLeagueConfig();
  const teams = useMemo(()=>[...new Set(data.map(row=>row.name))],[data]);
  const weeks = useMemo(()=>[...new Set(data.map(row=>row.gw))].sort((a,b)=>a-b),[data]);
  const first=weeks[0] ?? 1, last=weeks.at(-1) ?? 1;
  const progressTicks=useMemo(()=>[...new Set([first,...d3.ticks(first,last,4).filter(Number.isInteger).filter(week=>week>first && week<last),last])],[first,last]);
  const [selected,setSelected]=useState<string | null>(null);
  const [progress,setProgress]=useState<number | null>(null);
  const [playing,setPlaying]=useState(false);
  const [speed,setSpeed]=useState(1);
  const [recording,setRecording]=useState(false);
  const [recordPercent,setRecordPercent]=useState(0);
  const [recordError,setRecordError]=useState("");
  const [reducedMotion,setReducedMotion]=useState(false);
  const recordingRef=useRef<JourneyRecording | null>(null);
  const panelRef=useRef<HTMLDivElement>(null);
  const [visible,setVisible]=useState(true);
  const chartRef=useRef<HTMLDivElement>(null);
  const [measuredWidth,setMeasuredWidth]=useState(0);
  const value=progress ?? last;
  const gw=Math.min(last,Math.max(first,Math.floor(value+0.00001)));
  const archive=useJsonData<unknown>("/editorials.json");
  const bracketData=useJsonData<Record<string, Record<string, string>[]>>("/data/brackets.json");
  const [weeklyTransfers,setWeeklyTransfers]=useState<Map<number, Transfer[] | null> | null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    async function load() {
      const entries=await Promise.all(weeks.map(async week => {
        if (week===1) return [week, [] as Transfer[]] as const;
        try {
          const response=await fetch(`/data/blunders_${week-1}.csv`,{signal:controller.signal});
          if (!response.ok) return [week, null] as const;
          return [week,d3.csvParse(await response.text()).map(row=>mapTransfer(row as Record<string,string>))] as const;
        } catch { return [week, null] as const; }
      }));
      if (!controller.signal.aborted) setWeeklyTransfers(new Map(entries));
    }
    setWeeklyTransfers(null);void load();
    return ()=>controller.abort();
  },[weeks]);
  useEffect(()=>{
    const media=window.matchMedia("(prefers-reduced-motion: reduce)");
    const update=()=>{setReducedMotion(media.matches);if(media.matches)setPlaying(false);};update();media.addEventListener("change",update);
    return ()=>media.removeEventListener("change",update);
  },[]);
  useEffect(()=>{
    if(!playing || reducedMotion || !visible) return;
    let frame=0,previous=performance.now(),position=value,hold=0;
    function tick(now:number){const delta=Math.min(120,now-previous);previous=now;if(position>=last && autoPlay){hold+=delta;if(hold>=5000){position=first;hold=0;}}else position=Math.min(last,position+delta/1000*speed/(autoPlay ? 3.8 : 1));setProgress(position);if(position<last || autoPlay)frame=requestAnimationFrame(tick);else setPlaying(false);}
    frame=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(frame);
  // value is the starting position, not an animation dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[playing,speed,last,first,reducedMotion,visible,autoPlay]);
  useEffect(()=>{
    if(autoPlay && last>first && !window.matchMedia("(prefers-reduced-motion: reduce)").matches){setProgress(first);setPlaying(true);}
  },[autoPlay,first,last]);
  useEffect(()=>{
    let inView=true;
    const update=()=>setVisible(inView && !document.hidden);
    const observer=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;update();},{threshold:.15});
    if(panelRef.current)observer.observe(panelRef.current);
    document.addEventListener("visibilitychange",update);update();
    return ()=>{observer.disconnect();document.removeEventListener("visibilitychange",update);};
  },[]);
  useEffect(()=>{
    if(!chartRef.current)return;
    const observer=new ResizeObserver(([entry])=>setMeasuredWidth(Math.round(entry.contentRect.width)));
    observer.observe(chartRef.current);return ()=>observer.disconnect();
  },[]);
  useEffect(()=>()=>recordingRef.current?.cancel(),[]);
  const activePlaying=playing && (value<last || autoPlay) && !reducedMotion;
  const chartWidth=Math.max(280,measuredWidth || 860), chartHeight=318;
  const narrow=chartWidth<540;
  const chartRight=chartWidth-(narrow ? 100 : 130);
  const x=d3.scaleLinear().domain([first,Math.max(first+1,last)]).range([36,chartRight]);
  const y=d3.scaleLinear().domain([1,Math.max(2,teams.length)]).range([28,chartHeight-44]);
  const line=d3.line<StandingsEntry>().x(row=>x(row.gw)).y(row=>y(row.position));
  const story=useMemo(()=>journeyEditorialStory({data,points,facts,config,brackets:bracketData.data,archive:archive.data,transfers:weeklyTransfers?.get(gw) ?? (gw===1 ? [] : null),gw,first,selected}),[data,points,facts,config,bracketData.data,archive.data,weeklyTransfers,gw,first,selected]);
  const storyLoading=Boolean(factsLoading || archive.loading || bracketData.loading || (gw>1 && !weeklyTransfers));
  const headline={title:identifyTeams(story.title, config?.managers), deck:identifyTeams(story.deck, config?.managers)};
  const snapshot=useMemo(()=>weekSnapshot(data,gw),[data,gw]);
  const previous=useMemo(()=>weekSnapshot(data,gw-1),[data,gw]);
  const {milestones,longest}=useMemo(()=>{
    const milestones=weeks.filter((week,index)=>index===0 || weekSnapshot(data,week).filter(row=>row.position===1).map(row=>row.name).join("|")!==weekSnapshot(data,week-1).filter(row=>row.position===1).map(row=>row.name).join("|"));
    const counts=new Map<string,number>();weeks.forEach(week=>weekSnapshot(data,week).filter(row=>row.position===1).forEach(row=>counts.set(row.name,(counts.get(row.name)??0)+1)));
    return {milestones,longest:[...counts].sort((a,b)=>b[1]-a[1])[0]};
  },[data,weeks]);
  function seek(week:number){setPlaying(false);setProgress(Math.max(first,Math.min(last,week)));}
  async function download(){
    setRecordError("");setPlaying(false);
    try {
      if(typeof MediaRecorder==="undefined")throw new Error("Video export isn’t supported in this browser. You can still play and scrub through the season.");
      await Promise.all([document.fonts.load('400 24px "Plus Jakarta Sans"'), document.fonts.load('700 24px "Plus Jakarta Sans"')]);
      setRecording(true);setRecordPercent(0);
      const scoredByWeek = await Promise.all(weeks.map(async week => {
        if (week === 1) return [];
        if (weeklyTransfers?.has(week)) return weeklyTransfers.get(week) ?? null;
        try {
          const response = await fetch(`/data/blunders_${week-1}.csv`);
          if (!response.ok) return null;
          return d3.csvParse(await response.text()).map(row => mapTransfer(row as Record<string,string>));
        } catch { return null; }
      }));
      const stories = new Map(weeks.map((week,index) => {
        const article = journeyEditorialStory({data,points,facts,config,brackets:bracketData.data,archive:archive.data,transfers:scoredByWeek[index],gw:week,first,selected});
        return [week,{title:article.title,description:article.description}];
      }));
      const result=recordJourney(data,season,setRecordPercent,facts,selected,stories);recordingRef.current=result;await result.done;
    } catch(error){setRecordError(error instanceof Error ? error.message : "Could not record the journey");}
    finally{setRecording(false);recordingRef.current=null;}
  }
  return <div ref={panelRef} className={`panel journey-panel${compact ? " journey-hero" : ""}`}><div className="section-heading"><div><span className="eyebrow">THE SEASON CHRONICLE</span><h2 className="mt-2">The group chat, in graph form.</h2>{!compact && <p>Replay the weeks, watch the lead change, and follow your manager.</p>}</div>{compact ? <Link className="journey-detail-link" href="/journey/">Explore & download ↗</Link> : <button className="text-mint text-xs" disabled={recording || !data.length} onClick={download}>{recording ? `Recording ${recordPercent}%…` : "↓ Download season video"}</button>}</div>
    <div className="journey-story"><div><div className="journey-week"><strong>GW {gw}</strong><span>{season} season<br/>Week {gw} of {last} played</span></div><div className="journey-story-card"><div aria-live={activePlaying ? "off" : "polite"}><div key={`${gw}-${selected ?? "league"}`} className="journey-story-slide"><span className="story-kind">{storyLoading ? "Loading the week’s story…" : story.kind}</span><h3>{storyLoading ? "Finding the story…" : headline.title}</h3>{!storyLoading && headline.deck && <p className="journey-deck">{headline.deck}</p>}<p className="story-description">{storyLoading ? "Checking the published league results." : identifyTeams(story.description, config?.managers)}</p></div></div><div className="journey-card-footer"><div className="journey-card-actions" role="group" aria-label="Story playback controls"><button className="journey-step" onClick={()=>seek(gw-1)} disabled={gw<=first} aria-label="Previous gameweek">← <span>Previous</span></button><button className="journey-play" disabled={reducedMotion || last===first} onClick={()=>{if(activePlaying)setPlaying(false);else{if(value>=last)setProgress(first);setPlaying(true);}}} aria-label={activePlaying ? "Pause journey" : value>=last ? "Play season" : "Continue journey"}><span aria-hidden="true">{activePlaying ? "Ⅱ" : "▶"}</span> {activePlaying ? "Pause" : value>=last ? "Play" : "Continue"}</button><button className="journey-step" onClick={()=>seek(gw+1)} disabled={gw>=last} aria-label="Next gameweek"><span>Next</span> →</button></div>{gw <= (config?.datasetSeason?.lastFinishedGw ?? 0) && <Link className="journey-gazette-link" href={`/news/#gw-${gw}`}>Read the GW {gw} Gazette ↗</Link>}</div><div className="journey-progress"><input aria-label="Journey gameweek" aria-valuetext={`Gameweek ${gw} of ${last}`} type="range" min={first} max={last} value={gw} step="1" style={{"--journey-progress":`${last===first ? 100 : (gw-first)/(last-first)*100}%`} as CSSProperties} onChange={event=>seek(Number(event.target.value))}/><div className="journey-progress-ticks" aria-hidden="true"><div>{progressTicks.map((week,index)=><span key={week} className={index===0 ? "first" : index===progressTicks.length-1 ? "last" : ""} style={{left:`${last===first ? 0 : (week-first)/(last-first)*100}%`}}><i/>GW {week}</span>)}</div></div><div className="journey-progress-tools"><button onClick={()=>seek(first)}>↺ Restart</button><label>Speed <select aria-label="Playback speed" value={speed} onChange={event=>setSpeed(Number(event.target.value))}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option></select></label></div></div></div></div><div className="journey-stats"><span><strong>{Math.max(0,milestones.length-1)}</strong> lead changes</span><span><strong>{longest?.[0] ?? "—"}</strong> most weeks at the top{longest ? ` · ${longest[1]}` : ""}</span></div></div>
    {story.performance && !compact && <details className="journey-evidence"><summary>Who delivered? · {teamLabel(story.performance.teamName, config?.managers)} · {story.performance.points} pts</summary><p>Scoring XI including automatic substitutions, reconciled to the official weekly total. Transfer comparisons use next-gameweek points.</p><div>{story.performance.players.map(player=><span key={player.id}>{player.name}<strong>{player.points} pts</strong></span>)}</div></details>}

    {reducedMotion && <p className="text-xs mt-3">Reduced motion is enabled. Use the slider and week buttons to explore at your own pace.</p>}
    <div className="journey-grid"><div ref={chartRef} className="min-w-0"><div className="journey-chart"><svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`Standings journey through gameweek ${gw}. Use playback controls or the gameweek slider to explore.`}>
      {brackets.map((bracket,index)=><g key={index}>{bracket.startGw>=first && bracket.startGw<=last && <><rect x={x(bracket.startGw)} y="14" width={Math.max(0,x(Math.min(last,bracket.endGw))-x(bracket.startGw))} height={chartHeight-42} fill={index%2===0 ? "#ffffff03" : "transparent"}/><text x={x(bracket.startGw)+5} y="12" fill="#77897e" fontSize="9">BRACKET {index+1}</text></>}</g>)}
      {teams.map((_,index)=><g key={index}><line x1="36" x2={chartRight} y1={y(index+1)} y2={y(index+1)} stroke="#ffffff0c"/><text x="12" y={y(index+1)+4} fill="#a1afa6" fontSize="11">{index+1}</text></g>)}
      {[...new Set([first,...d3.ticks(first,last,narrow ? 4 : 8).filter(Number.isInteger),last])].map(week=><text key={week} x={x(week)} y={chartHeight-10} textAnchor="middle" fill="#a1afa6" fontSize="10">{week}</text>)}
      <line x1={x(value)} x2={x(value)} y1="22" y2={chartHeight-34} stroke="#e9c77c40" strokeDasharray="3 5"/>
      {teams.map((name,index)=>{
        const rows=data.filter(row=>row.name===name && row.gw<=value).sort((a,b)=>a.gw-b.gw);
        const pos=positionAt(data,name,value);
        const pathRows=pos!==undefined && value%1!==0 ? [...rows,{name,gw:value,position:pos}] : rows;
        const color=colors[index%colors.length];
        return <g key={name} opacity={selected && selected!==name ? .12 : 1}><path d={line(pathRows)??""} fill="none" stroke={color} strokeWidth={selected===name ? 3.5 : 2} strokeLinejoin="round"/>{pos!==undefined && <><circle cx={x(value)} cy={y(pos)} r={selected===name ? 5 : 3.5} fill={color}/><text x={x(value)+9} y={y(pos)+4} fill={color} fontSize={narrow ? 10 : 11}>{name}</text></>}</g>;
      })}
    </svg></div></div><div className="journey-leaderboard"><span className="eyebrow">THE TABLE · GW {gw}</span>{snapshot.map(row=>{const movement=(previous.find(p=>p.name===row.name)?.position ?? row.position)-row.position;return <button key={row.name} aria-pressed={selected===row.name} onClick={()=>setSelected(selected===row.name ? null : row.name)}><span style={{color:colors[teams.indexOf(row.name)%colors.length]}}>{row.position}</span><strong>{row.name}<small>{points.find(p=>p.name===row.name && p.gw===gw)?.points.toLocaleString() ?? "—"} pts</small></strong><span className={movement>0 ? "standings-movement-up" : movement<0 ? "standings-movement-down" : ""}>{movement>0 ? `↑${movement}` : movement<0 ? `↓${Math.abs(movement)}` : "—"}</span></button>;})}</div></div>
    {compact && <label className="hero-manager">Follow a manager<select aria-label="Follow a manager" value={selected ?? ""} onChange={event=>setSelected(event.target.value || null)}><option value="">The whole league</option>{teams.map(name=><option key={name}>{name}</option>)}</select></label>}
    {!compact && <div className="chart-legend" aria-label="Highlight manager"><button aria-pressed={!selected} onClick={()=>setSelected(null)}>All managers</button>{teams.map((name,index)=><button key={name} aria-pressed={selected===name} onClick={()=>setSelected(selected===name ? null : name)} style={{color:colors[index%colors.length]}}>{name}</button>)}</div>}
    {!compact && <div className="journey-milestones"><span className="eyebrow">TURNING POINTS</span>{milestones.map(week=><button key={week} aria-pressed={gw===week} onClick={()=>seek(week)}>GW {week}<span>{weekSnapshot(data,week).filter(row=>row.position===1).map(row=>row.name).join(" & ")} {week===first ? "opens on top" : "takes the lead"}</span></button>)}</div>}
    {recording && <p className="text-xs mt-3" role="status">Creating your season video · {recordPercent}% <button className="text-mint ml-3" onClick={()=>recordingRef.current?.cancel()}>Cancel recording</button></p>}
    {recordError && <p role="alert" className="text-error text-xs mt-3">{recordError}</p>}
  </div>;
}
