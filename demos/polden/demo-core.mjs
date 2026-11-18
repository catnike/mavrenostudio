export function demoCore(ctx){
  var DAYMS=864e5,POOL=60,db=ctx.state.bookings,cache={},edited=ctx.state.salon;
  var FIRST=['Мария','Екатерина','Ольга','Наталья','Юлия','Анастасия','Ирина','Татьяна','Светлана','Полина','Ксения','Виктория'];
  var LAST=['А.','В.','Г.','К.','Л.','М.','Н.','С.'];
  function num(d){var p=d.split('-');return Math.round(Date.UTC(+p[0],+p[1]-1,+p[2])/DAYMS);}
  function iso(n){return new Date(n*DAYMS).toISOString().slice(0,10);}
  function add(d,n){return iso(num(d)+n);}
  function wday(d){return (new Date(num(d)*DAYMS).getUTCDay()+6)%7;}
  function tm(s){var p=s.split(':');return +p[0]*60+ +p[1];}
  function hm(m){return ('0'+Math.floor(m/60)).slice(-2)+':'+('0'+m%60).slice(-2);}
  function err(code,detail){var e=new Error(code);e.code=code;e.detail=detail;return e;}
  function cleanPhone(v){
    var d=String(v||'').replace(/\D/g,'');
    if(d.length===11&&d.charAt(0)==='8')d='7'+d.slice(1);else if(d.length===10)d='7'+d;
    return d.length>=11&&d.length<=15?'+'+d:'';
  }
  function byId(list,id){for(var i=0;i<list.length;i++)if(list[i].id===id)return list[i];return null;}

  /* Каталог: встроенный или изменённый в демо-админке */
  function salon(){
    return edited||ctx.base;
  }
  function publicSalon(){
    var s=salon(),services=s.services.filter(function(x){return !x.archived;}),ids={};
    services.forEach(function(x){ids[x.id]=1;});
    var out={};for(var k in s)out[k]=s[k];
    out.services=services;
    out.masters=s.masters.filter(function(m){return !m.archived;}).map(function(m){
      var c={};for(var k in m)c[k]=m[k];
      c.services=m.services.filter(function(x){return ids[x];});
      return c;
    });
    return out;
  }
  function svc(id){return byId(salon().services,id)||byId(ctx.base.services,id);}
  function mst(id){return byId(salon().masters,id)||byId(ctx.base.masters,id);}
  function mastersFor(id){return salon().masters.filter(function(m){return !m.archived&&m.services.indexOf(id)>=0;});}

  function load(){
    if(db)return db;
    if(!db||!db.items){
      db={items:[],off:[],next:ctx.state.nextId};
      /* один прошлый визит «свой», чтобы в приложении было что повторить */
      db.items.push({id:db.next++,status:'active',mine:true,date:add(ctx.today(),-21),start:660,end:750,serviceId:'mani_gel',masterId:'darya',
        price:2600,clientName:'Вы',phone:'+79001234567',comment:'',source:'app',confirmed:false,rating:null,tg:true});
    }
    return db;
  }
  function save(){ctx.state.bookings=db;}
  function rng(seed){
    var h=2166136261;
    for(var i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619);}
    return function(){h=(h+0x6D2B79F5)|0;var t=h;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
  }
  function person(i){
    var r=rng('client'+i);
    return {name:FIRST[i%FIRST.length]+' '+LAST[Math.floor(i/FIRST.length)%LAST.length],phone:'+7900'+String(1000000+Math.floor(r()*8999999))};
  }
  /* Придуманные записи: одинаковые при каждом открытии, из постоянного круга в 60 клиентов */
  function seeds(date){
    if(cache[date])return cache[date];
    var out=[],w=String(wday(date)),base=ctx.base,step=base.slot_step,past=date<ctx.today();
    base.masters.forEach(function(m){
      var work=m.work[w];
      if(!work)return;
      var r=rng(date+m.id),n=1+Math.floor(r()*3),a=tm(work[0]),z=tm(work[1]),taken=[];
      if(m.break)taken.push([tm(m.break[0]),tm(m.break[1])]);
      for(var i=0;i<n;i++){
        var s=byId(base.services,m.services[Math.floor(r()*m.services.length)]);
        var count=Math.floor((z-s.min-a)/step)+1,pos=r(),who=r(),cf=r(),rt=r(),ns=r(),nw=r(),nx=r();
        if(count<1)continue;
        var t=a+Math.floor(pos*count)*step;
        if(taken.some(function(x){return t<x[1]&&t+s.min>x[0];}))continue;
        taken.push([t,t+s.min]);
        /* каждый восьмой визит — новый клиент не из постоянного круга */
        var p=person(nw<0.12?POOL+Math.floor(nx*5000):Math.floor(who*POOL)),missed=past&&ns<0.03;
        out.push({id:'s-'+date+'-'+m.id+'-'+i,status:missed?'noshow':'active',mine:false,date:date,start:t,end:t+s.min,serviceId:s.id,masterId:m.id,
          price:s.price,clientName:p.name,phone:p.phone,comment:'',source:who<0.15?'admin':'app',confirmed:cf<0.4,
          rating:(past&&!missed&&rt<0.55)?(rt<0.38?5:rt<0.5?4:rt<0.54?3:2):null,tg:who>=0.15});
      }
    });
    cache[date]=out;
    return out;
  }
  function items(date,withCancelled){
    var d=load();
    return seeds(date).filter(function(x){return d.off.indexOf(x.id)<0;})
      .concat(d.items.filter(function(x){return x.date===date&&(withCancelled||x.status!=='cancelled');}));
  }
  function range(from,to,withCancelled){
    var out=[];
    for(var n=num(from);n<=num(to);n++)out=out.concat(items(iso(n),withCancelled));
    return out;
  }
  function find(id){
    var d=load();
    if(typeof id==='string'){
      if(d.off.indexOf(id)>=0)return null;
      return byId(seeds(id.slice(2,12)),id);
    }
    return byId(d.items,id);
  }
  /* Придуманную запись перед изменением превращаем в обычную */
  function own(id){
    var x=find(id),d=load();
    if(!x)throw err('not_found');
    if(typeof id!=='string')return x;
    var c={};for(var k in x)c[k]=x[k];
    c.id=d.next++;d.off.push(id);d.items.push(c);
    return c;
  }
  function busy(date,exclude){
    var map={};
    items(date).forEach(function(x){
      if(x.id!==exclude&&(x.status==='active'||x.status==='block'))(map[x.masterId]=map[x.masterId]||[]).push([x.start,x.end]);
    });
    return map;
  }
  function starts(m,minutes,date,bz,lead){
    var s=salon(),n=num(date)-num(ctx.today());
    if(n<0||n>s.horizon_days)return [];
    var work=m.work[String(wday(date))];
    if(!work)return [];
    var a=tm(work[0]),z=tm(work[1]),bs=m.break?tm(m.break[0]):0,be=m.break?tm(m.break[1]):0;
    var floor=n===0?ctx.nowMin()+(lead===undefined?s.lead_minutes:lead):-1e6,taken=bz[m.id]||[],out=[];
    for(var t=a;t<=z-minutes;t+=s.slot_step){
      if(t<floor)continue;
      if(m.break&&t<be&&t+minutes>bs)continue;
      if(taken.some(function(x){return t<x[1]&&t+minutes>x[0];}))continue;
      out.push(t);
    }
    return out;
  }
  function loadOf(list){return (list||[]).reduce(function(sum,x){return sum+x[1]-x[0];},0);}
  function pick(serviceId,masterId,date,t,exclude,lead){
    var s=svc(serviceId);
    if(!s)throw err('bad_service');
    var bz=busy(date,exclude);
    var cands=(!masterId||masterId==='any')?mastersFor(s.id):[mst(masterId)].filter(function(m){return m&&!m.archived;});
    var free=cands.filter(function(m){return m.services.indexOf(s.id)>=0&&starts(m,s.min,date,bz,lead).indexOf(t)>=0;});
    if(!free.length)throw err('taken');
    free.sort(function(x,y){return loadOf(bz[x.id])-loadOf(bz[y.id]);});
    return {s:s,m:free[0]};
  }
  function view(x,admin){
    var s=svc(x.serviceId)||{},m=mst(x.masterId)||{};
    var o={id:x.id,kind:x.status==='block'?'block':'booking',status:x.status,date:x.date,time:hm(x.start),end:hm(x.end),
      serviceId:x.serviceId,service:s.name||'',masterId:x.masterId,master:m.name||'',price:x.price,priceFrom:!!s.from,confirmed:!!x.confirmed};
    if(admin){o.clientName=x.clientName;o.phone=x.phone;o.comment=x.comment;o.source=x.source;o.rating=x.rating||null;o.tg=!!x.tg;}
    return o;
  }
  function ended(x){return x.date<ctx.today()||(x.date===ctx.today()&&x.end<=ctx.nowMin());}
  function minutesUntil(x){return (num(x.date)-num(ctx.today()))*1440+x.start-ctx.nowMin();}
  function adminLead(){return -salon().slot_step;}
  function key(x){return x.date+hm(x.start);}

  return {
    salon:salon,publicSalon:publicSalon,
    slots:function(serviceId,exclude,admin){
      var s=svc(serviceId),sal=salon(),days={};
      if(!s)throw err('bad_service');
      var ms=mastersFor(serviceId);
      for(var i=0;i<=sal.horizon_days;i++){
        var date=add(ctx.today(),i),bz=busy(date,exclude),map={};
        ms.forEach(function(m){starts(m,s.min,date,bz,admin?adminLead():undefined).forEach(function(t){(map[t]=map[t]||[]).push(m.id);});});
        var keys=Object.keys(map).map(Number).sort(function(a,b){return a-b;});
        if(keys.length)days[date]=keys.map(function(t){return {t:hm(t),m:map[t]};});
      }
      return days;
    },
    book:function(d,mine){
      var data=load(),t=tm(d.time),phone=cleanPhone(d.phone);
      if(!String(d.name||'').trim())throw err('bad_name');
      if(!phone)throw err('bad_phone');
      if(mine&&data.items.filter(function(x){return x.mine&&x.status==='active'&&!ended(x);}).length>=salon().max_active)throw err('limit');
      var p=pick(d.serviceId,d.masterId,d.date,t,undefined,mine?undefined:adminLead());
      var x={id:data.next++,status:'active',mine:!!mine,date:d.date,start:t,end:t+p.s.min,serviceId:p.s.id,masterId:p.m.id,price:p.s.price,
        clientName:String(d.name).trim(),phone:phone,comment:d.comment||'',source:mine?'app':'admin',confirmed:false,rating:null,tg:!!mine};
      data.items.push(x);save();
      return view(x,!mine);
    },
    listMine:function(){
      var all=load().items.filter(function(x){return x.mine&&x.status==='active';});
      return {
        upcoming:all.filter(function(x){return !ended(x);}).sort(function(a,b){return key(a)<key(b)?-1:1;}).map(function(x){return view(x);}),
        past:all.filter(ended).sort(function(a,b){return key(a)<key(b)?1:-1;}).slice(0,5).map(function(x){return view(x);})
      };
    },
    mineChecked:function(id){
      var x=load().items.filter(function(i){return i.id===id&&i.mine&&i.status==='active';})[0];
      if(!x)throw err('not_found');
      if(minutesUntil(x)<=0)throw err('past');
      if(minutesUntil(x)<salon().cancel_minutes)throw err('too_late');
      return x;
    },
    cancelMine:function(id){this.mineChecked(id).status='cancelled';save();return {};},
    rescheduleMine:function(d){
      var x=this.mineChecked(d.id),t=tm(d.time),p=pick(x.serviceId,d.masterId||x.masterId,d.date,t,x.id);
      x.date=d.date;x.start=t;x.end=t+p.s.min;x.masterId=p.m.id;x.confirmed=false;save();
      return view(x);
    },
    day:function(date){
      return items(date).slice().sort(function(a,b){return a.start-b.start;}).map(function(x){return view(x,true);});
    },
    adminCancel:function(id){own(id).status='cancelled';save();return {};},
    move:function(d){
      var src=find(d.id);
      if(!src||src.status!=='active')throw err('not_found');
      var t=tm(d.time),p=pick(src.serviceId,d.masterId||src.masterId,d.date,t,src.id,adminLead()),x=own(d.id);
      x.date=d.date;x.start=t;x.end=t+p.s.min;x.masterId=p.m.id;x.confirmed=false;save();
      return view(x,true);
    },
    noshow:function(id,value){
      var src=find(id);
      if(!src||(src.status!=='active'&&src.status!=='noshow'))throw err('not_found');
      if(value&&minutesUntil(src)>0)throw err('not_started');
      own(id).status=value?'noshow':'active';save();
      return {};
    },
    block:function(d){
      var data=load(),a=tm(d.from),z=tm(d.to);
      if(!mst(d.masterId)||z<=a)throw err('bad_time');
      var conflicts=items(d.date).filter(function(x){return x.status==='active'&&x.masterId===d.masterId&&x.start<z&&x.end>a;}).length;
      data.items.push({id:data.next++,status:'block',mine:false,date:d.date,start:a,end:z,serviceId:'',masterId:d.masterId,price:0,
        clientName:d.note||'',phone:'',comment:'',source:'admin',confirmed:false,rating:null,tg:false});
      save();
      return {conflicts:conflicts};
    },
    unblock:function(id){var data=load();data.items=data.items.filter(function(x){return x.id!==id;});save();return {};},
    clients:function(q){
      var today=ctx.today(),all=range(add(today,-180),add(today,salon().horizon_days),true),agg={},out=[];
      all.filter(function(x){return x.status!=='block'&&x.phone;}).sort(function(a,b){return key(a)<key(b)?-1:1;}).forEach(function(x){
        var c=agg[x.phone]||(agg[x.phone]={phone:x.phone,name:'',visits:0,spent:0,upcoming:0,cancelled:0,noshow:0,last:'',next:'',tg:false,r:[]});
        if(x.clientName)c.name=x.clientName;
        c.tg=c.tg||!!x.tg;
        if(x.status==='cancelled')c.cancelled++;
        else if(x.status==='noshow')c.noshow++;
        else if(ended(x)){c.visits++;c.spent+=x.price;c.last=x.date;if(x.rating)c.r.push(x.rating);}
        else{c.upcoming++;c.next=c.next||x.date+' '+hm(x.start);}
      });
      q=String(q||'').trim().toLowerCase();
      var digits=q.replace(/\D/g,'');
      Object.keys(agg).forEach(function(k){
        var c=agg[k];
        c.rating=c.r.length?Math.round(c.r.reduce(function(a,b){return a+b;},0)/c.r.length*10)/10:null;
        delete c.r;
        if(q&&c.name.toLowerCase().indexOf(q)<0&&!(digits&&c.phone.indexOf(digits)>=0))return;
        out.push(c);
      });
      function rank(c){return c.last>c.next.slice(0,10)?c.last:c.next.slice(0,10);}
      return out.sort(function(a,b){return rank(a)<rank(b)?1:-1;}).slice(0,300);
    },
    clientHistory:function(phone){
      var today=ctx.today();
      return range(add(today,-180),add(today,salon().horizon_days),true)
        .filter(function(x){return x.phone===phone&&x.status!=='block';})
        .sort(function(a,b){return key(a)<key(b)?1:-1;}).slice(0,40).map(function(x){return view(x,true);});
    },
    stats:function(from,to){
      var sal=salon(),days=[],dayMap={},masters={},services={},ratings=[],phones={};
      var total={revenue:0,visits:0,planned:0,plannedRevenue:0,cancelled:0,noshow:0};
      sal.masters.forEach(function(m){masters[m.id]={id:m.id,name:m.name,visits:0,revenue:0,busy:0,work:0};});
      for(var n=num(from);n<=num(to);n++){
        var d=iso(n),row={date:d,revenue:0,visits:0,planned:0};
        days.push(row);dayMap[d]=row;
        sal.masters.forEach(function(m){
          var work=m.work[String(wday(d))];
          if(!work||m.archived)return;
          masters[m.id].work+=Math.max(0,tm(work[1])-tm(work[0])-(m.break?tm(m.break[1])-tm(m.break[0]):0));
        });
      }
      range(from,to,true).forEach(function(x){
        var m=masters[x.masterId];
        if(x.status==='block'){if(m)m.work=Math.max(0,m.work-(x.end-x.start));return;}
        if(x.status==='cancelled'){total.cancelled++;return;}
        if(x.status==='noshow'){total.noshow++;return;}
        if(m)m.busy+=x.end-x.start;
        if(x.phone)phones[x.phone]=1;
        if(ended(x)){
          total.visits++;total.revenue+=x.price;dayMap[x.date].visits++;dayMap[x.date].revenue+=x.price;
          if(m){m.visits++;m.revenue+=x.price;}
          var sv=services[x.serviceId]||(services[x.serviceId]={name:(svc(x.serviceId)||{}).name||'Удалённая услуга',count:0,revenue:0});
          sv.count++;sv.revenue+=x.price;
          if(x.rating)ratings.push(x.rating);
        }else{total.planned++;total.plannedRevenue+=x.price;dayMap[x.date].planned+=x.price;}
      });
      /* новым считаем клиента, у которого за полгода до периода визитов не было */
      var before={};
      range(add(from,-180),add(from,-1)).forEach(function(x){if(x.phone&&x.status!=='block')before[x.phone]=1;});
      var all=Object.keys(phones),fresh=all.filter(function(p){return !before[p];}).length;
      var list=Object.keys(masters).map(function(k){return masters[k];}).filter(function(m){return m.work||m.busy;});
      var busyAll=list.reduce(function(a,m){return a+m.busy;},0),workAll=list.reduce(function(a,m){return a+m.work;},0);
      return {from:from,to:to,total:total,days:days,masters:list,
        services:Object.keys(services).map(function(k){return services[k];}).sort(function(a,b){return b.count-a.count;}).slice(0,8),
        rating:ratings.length?Math.round(ratings.reduce(function(a,b){return a+b;},0)/ratings.length*100)/100:null,ratings:ratings.length,
        clients:{all:all.length,'new':fresh,returning:all.length-fresh},load:workAll?Math.round(busyAll/workAll*1000)/1000:0};
    },
    saveSalon:function(s){
      function need(v,what){if(!String(v||'').trim())throw err('bad_salon','Заполните поле «'+what+'».');}
      function span(a,what){if(!a||a.length!==2||!(tm(a[0])<tm(a[1])))throw err('bad_salon',what+': время начала должно быть раньше времени окончания.');}
      need(s.name,'Название');need(s.address,'Адрес');need(s.phone,'Телефон');span([s.open,s.close],'Часы работы');
      s.services.forEach(function(x){
        need(x.name,'Название услуги');
        if(!(x.min>=15&&x.min<=600)||x.min%5)throw err('bad_salon','Длительность услуги «'+x.name+'»: от 15 до 600 минут, кратно 5.');
        if(!(x.price>=0))throw err('bad_salon','Цена услуги «'+x.name+'»: укажите число.');
      });
      s.masters.forEach(function(m){
        need(m.name,'Имя мастера');
        Object.keys(m.work).forEach(function(k){span(m.work[k],'График мастера '+m.name);});
        if(m.break)span(m.break,'Перерыв мастера '+m.name);
      });
      /* услуги и мастеров из стартового набора удалять нельзя: на них ссылаются придуманные записи */
      ctx.base.services.forEach(function(x){if(!byId(s.services,x.id))throw err('in_use','У этой услуги есть записи. Её нельзя удалить, но можно скрыть от клиентов.');});
      ctx.base.masters.forEach(function(m){if(!byId(s.masters,m.id))throw err('in_use','У этого мастера есть записи. Его нельзя удалить, но можно скрыть от клиентов.');});
      edited=JSON.parse(JSON.stringify(s));
      ctx.state.salon=edited;
      return edited;
    },
    reset:function(){
      ctx.state.nextId=load().next;
      ctx.state.bookings=null;ctx.state.salon=null;
    }
  };
}
