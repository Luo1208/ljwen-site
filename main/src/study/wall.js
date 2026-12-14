// D · 失重. Every voice follows the receiver's mute and stop controls.
export function wallMix(sound, start, night, score, answerAt) {
  const ctx = sound.ctx, bus = sound.walkieBusGain;
  if (!night) return bus;
  const bed = ctx.createGain(), extra = ctx.createGain(), orchestra=ctx.createGain(), ring=ctx.createGain();
  bed.connect(bus);
  extra.connect(bus);
  orchestra.connect(bus);
  ring.connect(bus);
  const contacts = score.contacts.map(t => score.wallOffset + t);
  const tone = (at, pan, hz, to, volume, attack, length, shape = 'sine',out=extra,hold=0) => {
    if(at<ctx.currentTime-.12) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain(), speaker = ctx.createStereoPanner();
    speaker.pan.value = Math.min(.94, Math.max(-.94, pan));
    if(typeof shape==='string')osc.type = shape;
    else osc.setPeriodicWave(shape);
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * .68);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    if(hold)gain.gain.linearRampToValueAtTime(volume*.86,at+attack+hold);
    gain.gain.exponentialRampToValueAtTime(.00005, at + length);
    osc.connect(gain).connect(speaker).connect(out);
    osc.start(at);
    osc.stop(at + length + .01);
  };
  // A sustained bowed sound under the original ten notes.
  const bow=ctx.createPeriodicWave(new Float32Array(10),Float32Array.from([0,1,.41,.27,.09,.135,.06,.027,.02,.012]));
  const parts=[
    [10.72,2.26,[130.81,196,247,293.66],.029],
    [12.52,2.07,[98,146.83,247,329.63],.043],
    [13.97,1.82,[82.41,164.81,247,392],.056],
    [15.42,1.51,[110,164.81,293.66,440],.051],
    [16.42,2.02,[82.41,164.81,247,329.63,493.88,659.25],.067]
  ];
  for(const [at,dur,chord,vol] of parts)chord.forEach((hz,i)=>{
    for(const side of [-1,1]){
      const detune=side*(.0019+.0005*i);
      tone(start+at+i*.018+side*.008,side*(i?.69:.18),hz*(.988+detune),hz*(1+detune),
        vol/(1+i*.31),dur*.39,dur,bow,orchestra,dur*.34);
    }
  });
  // Build pressure between the bulbs rather than doubling every attack.
  for(const [i,t] of contacts.slice(3,9).entries()){
    const f=[82.41,123.47,164.81,110,123.47,164.81][i];
    tone(start+t,0,153,49,.14+i*.012,.005,.46,'sine',orchestra);
    for(let n=1;n<=(i>=3?3:1);n++){
      const at=t+(contacts[i+4]-t)*n/4;
      if(at<17.45)tone(start+at,n%2?.48:-.48,f*2,f*2,.046+i*.004,.015,.32,bow,orchestra);
    }
  }
  // In D the chord lands on the eighth light after the short vacuum.
  for(let n=0;n<6;n++){
    const hz=[147,165,196,247,329.63,493.88][n];
    tone(start+15.38+n*.04,n%2?.79:-.79,hz*.5,hz,.024,1.55,2.25,'sine',orchestra);
  }
  // The last letter follows the visitor, so score the hold from the contact,
  // never a particular glyph. The high, wide voices leave first. A quiet
  // fifth carries the swing back to the receiver without masking the relay.
  const last=contacts.at(-1),lit=last+score.lag,turn=19.52;
  const sustain=ctx.createPeriodicWave(new Float32Array(5),Float32Array.from([0,1,.17,.064,.019]));
  for(const [hz,amp,width,release] of [
    [82.41,.086,.10,answerAt-.12],[164.81,.074,.28,answerAt+.1],
    [246.94,.061,.46,answerAt-.05],[329.63,.049,.65,answerAt-.38],
    [493.88,.038,.78,turn+1.46],[659.25,.026,.85,turn+.83]
  ]){
    for(const side of [-1,1]){
      const osc=ctx.createOscillator(),env=ctx.createGain(),pos=ctx.createStereoPanner();
      osc.setPeriodicWave(sustain);
      osc.frequency.value=hz*(1+side*width*.002);
      pos.pan.value=side*width;
      const at=last-.86+width*.13;
      const g=env.gain,level=amp*.68;
      g.setValueAtTime(0,start+at);
      g.linearRampToValueAtTime(level,start+last-.08);
      g.linearRampToValueAtTime(level*(1-width*.36),start+lit+.07);
      // Keep the mids below the last words, then fill the breath they leave
      // at ~19.2 s. The long decrescendo starts with the actual camera move.
      g.linearRampToValueAtTime(level*(.86-width*.45),start+18.91);
      g.linearRampToValueAtTime(level*(1.08-width*.32),start+turn);
      g.linearRampToValueAtTime(level*.36,start+turn+(release-turn)*.64);
      g.linearRampToValueAtTime(0,start+release);
      osc.connect(env).connect(pos).connect(ring);
      osc.start(start+at);osc.stop(start+release+.02);
    }
  }
  sound.wallHit = pan => {
    const now = ctx.currentTime;
    const i = contacts.findIndex(t => Math.abs(now - start - t) < .15);
    if (i < 0) return;
    const t = start + contacts[i], light = t + score.lag;
    const x = pan * 1.35, pursuit = i >= 3, near = i / 9;
    // Keep the knock local; let a soft reflection land on the actual bulb.
    if (i === 9) {
      tone(now, x, 620, 180, .15, .003, .115, 'triangle');
      tone(light,x,330.1,329.63,.046,.074,1.57,'sine',ring,.22);
      tone(light,-x*.56,164.7,164.81,.047,.106,1.94,'sine',ring,.37);
      return;
    }
    if (pursuit) {
      tone(now,x,364,97,.111+near*.062,.003,.16,'triangle');
      tone(light,x,948,887,.045,.005,.29);
      if(i===7||i===8)tone(light,-x,176,53,.24,.004,.38);
    }
    {
      // C/G into E minor, keyed to the record under the voice.
      const f = [196, 294, 247, 165, 196, 247, 330, 494, 659][i];
      tone(now, x * .6, f / 2, f / 2, .122, .012, .51, 'triangle');
      tone(now, x, f, f, .052, .022, .42);
      if (pursuit) {
        tone(t + .23, -x, f, f, .064, .013, .25, 'triangle');
        tone(t + .26, x, f * 1.5, f * 1.5, .041, .015, .31);
      }
      tone(light, x, f * 2.02, f * 2, .083, .009, .55, 'triangle');
      tone(light + .018, x, f * 2.012, f * 2, .04, .033, .59);
      tone(light, 0, 104, 60, .105, .006, .29);
    }
  };
  // D · 失重: briefly pull the accompaniment away before the eighth light.
  {
    const now = ctx.currentTime;
    function cue(node,initial,events){
      const p=node.gain;p.cancelScheduledValues(now);
      p.setTargetAtTime(events.filter(e=>start+e[0]<=now).at(-1)?.[1]??initial,now,.018);
      for(const [at,gain,tau] of events)if(start+at>now)p.setTargetAtTime(gain,start+at,tau);
    }
    cue(bed,1,[[11,1.19,.14],[13.58,1.36,.34],[15.47,.32,.075],[16.39,1.54,.045],[17.46,1,.04]]);
    cue(orchestra,0,[[10.6,.82,.1],[13.55,1,.16],[15.44,.02,.065],[16.4,1.35,.06],[17.48,.75,.23]]);
    cue(extra,1,[[13.52,1.21,.15],[15.52,.45,.065],[16.39,1.33,.045],[17.56,.94,.16]]);
  }
  sound.wallStop = () => {
    extra.disconnect();
    orchestra.disconnect();
    ring.disconnect();
    bed.disconnect();
    sound.wallHit = sound.wallStop = null;
  };
  return bed;
}

export function foley(sound,kind){
  const ctx=sound.ctx;
  if(!ctx||!sound.state.enabled||!sound.roomBus)return;
  const pan=ctx.createStereoPanner();pan.pan.value=kind==='left'?-.78:.16;pan.connect(sound.roomBus);
  const water=kind==='water',now=ctx.currentTime;
  for(let i=0;i<(water?44:2);i++){
    const t=now+(water?i*.020+Math.random()*.013:i*.18);
    const note=ctx.createOscillator(),g=ctx.createGain();
    const f=water?390+Math.random()*1100:880-i*220;
    note.frequency.setValueAtTime(f,t);note.frequency.exponentialRampToValueAtTime(f*(water?1.65:.92),t+.05);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(water?.018:.068,t+.003);
    g.gain.exponentialRampToValueAtTime(.00005,t+(water?.085:.29));
    note.connect(g).connect(pan);note.start(t);note.stop(t+.31);
  }
}
