/* Local stand-in for the claude.ai `room` capability, for testing on localhost only.
   Copies of the page on the same origin (tabs or iframes) share presence over a BroadcastChannel,
   with a little added delay and the same 4 KiB presence limit. Not published. */
(function(){
  if(window.claude)return;
  const ch=new BroadcastChannel('vaelmoor-mock-room');
  const ME=Math.random().toString(36).slice(2,10),LAT=60;
  const rooms=new Map();
  function rebuild(st){
    const arr=[Object.freeze({peer:ME,by:null,isMe:true,sameTab:true,kind:'viewer',guest:false,presence:Object.freeze({...st.my}),updatedAt:Date.now()})];
    for(const o of st.others.values())arr.push(o.peer);
    st.snap=Object.freeze(arr);
    for(const f of st.subs)try{f({peers:st.snap,joined:[],left:[],updated:[]})}catch(e){}
  }
  function deliver(st,m,mine){const s=st.ev[m.topic];if(!s)return;for(const f of s)try{f({topic:m.topic,data:m.data,peer:m.peer,by:null,isMe:mine,sameTab:mine,kind:'viewer',guest:false})}catch(e){}}
  function room(name){
    if(rooms.has(name))return rooms.get(name).api;
    const st={name,my:{},others:new Map(),snap:Object.freeze([]),subs:new Set(),dirty:true,lastSent:0,ev:{}};
    st.api={name,
      presence(patch){
        const next={...st.my};for(const k in patch){if(patch[k]===null)delete next[k];else next[k]=patch[k]}
        const sz=new TextEncoder().encode(JSON.stringify(next)).length;
        if(sz>4096){console.warn('[mock room] presence over 4 KiB:',sz);return Promise.reject({code:'invalid_argument',message:'presence over 4 KiB: '+sz})}
        st.my=next;st.dirty=true;rebuild(st);return Promise.resolve();
      },
      peers(){return st.snap},
      onPeers(fn){st.subs.add(fn);setTimeout(()=>fn({peers:st.snap,joined:st.snap,left:[],updated:[]}),0);return()=>st.subs.delete(fn)},
      connected(){return true},
      onConnection(fn){setTimeout(()=>fn(true),0);return()=>{}},
      emit(topic,data){const m={t:'ev',room:name,topic,data,peer:ME};ch.postMessage(m);setTimeout(()=>deliver(st,m,true),0);return Promise.resolve()},
      on(topic,fn){(st.ev[topic]||(st.ev[topic]=new Set())).add(fn);return()=>st.ev[topic].delete(fn)},
      leave(){rooms.delete(name);ch.postMessage({t:'bye',room:name,peer:ME});return Promise.resolve()},
      join(n){return Promise.resolve(room(n))}};
    rooms.set(name,st);rebuild(st);ch.postMessage({t:'hello',room:name,peer:ME});
    return st.api;
  }
  setInterval(()=>{
    const now=Date.now();
    for(const st of rooms.values()){
      if(st.dirty||now-st.lastSent>1000){st.dirty=false;st.lastSent=now;ch.postMessage({t:'pres',room:st.name,peer:ME,presence:st.my})}
      let gone=false;for(const [p,o] of st.others)if(now-o.heard>3000){st.others.delete(p);gone=true}
      if(gone)rebuild(st);
    }
  },33);
  ch.onmessage=ev=>setTimeout(()=>{
    const m=ev.data,st=rooms.get(m.room);if(!st)return;
    if(m.t==='ev'){deliver(st,m,false);return}
    if(m.t==='hello'){st.dirty=true;return}
    if(m.t==='bye'){st.others.delete(m.peer);rebuild(st);return}
    if(m.t==='pres'){st.others.set(m.peer,{heard:Date.now(),peer:Object.freeze({peer:m.peer,by:null,isMe:true,sameTab:false,kind:'viewer',guest:false,presence:Object.freeze(m.presence),updatedAt:Date.now()})});rebuild(st)}
  },LAT);
  addEventListener('pagehide',()=>{for(const st of rooms.values())ch.postMessage({t:'bye',room:st.name,peer:ME})});
  const lobby=room('lobby');
  window.claude={use:async n=>n==='room'?lobby:null};
})();
