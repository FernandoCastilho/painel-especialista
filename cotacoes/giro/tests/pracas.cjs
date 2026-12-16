/* global cadastroGiro, calendarFor, cidades, parseLocalDates */
// Conferência de integridade. A existência de uma data não implica cobertura completa.
process.chdir(require('node:path').join(__dirname,'../dist'));
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
for(const f of ['cidades','estados','locais','referencias','calendar','praca'])vm.runInThisContext(fs.readFileSync(f+'.js','utf8'));
assert.equal(cidades.length,5571);assert.equal(new Set(cidades).size,cidades.length);
const allCities=new Set(cidades);
for(const city of Object.keys(cadastroGiro.rows))assert(allCities.has(city));
for(const [source,url] of cadastroGiro.sources){assert(source);assert(['https:','http:'].includes(new URL(url).protocol))}
assert.deepEqual(parseLocalDates('15/01/2027, 2027-01-15; 29/02/2028'),['2027-01-15','2028-02-29']);
for(const s of ['29/02/2027','31/04/2027','2026-02-30','11/13/2027','', '2027-02-02 x'])assert.throws(()=>parseLocalDates(s));
const totals={};
for(const year of [2026,2027,2028]){
 const count=totals[year]={automatic:0,withAnnual:0,projectedOnly:0,suggestionsOnly:0,noLocal:0,withWeekday:0,dates:0};
 for(const city of cidades){
   const cal=calendarFor(city),rows=cal.entries(year),set=new Set();
   const local=rows.filter(r=>r.kind==='Municipal'||r.kind==='Distrital'),auto=local.filter(d=>!d.optional);
   assert.equal(cal.hasLocalFor(year),!!auto.length,city);
   if(auto.length){
     count.automatic++;
     if(auto.some(r=>!r.projected))count.withAnnual++;else count.projectedOnly++;
     if(auto.some(r=>![0,6].includes(new Date(r.iso).getUTCDay())))count.withWeekday++;
   }else if(local.length)count.suggestionsOnly++;else count.noLocal++;
   const removed=calendarFor(city,[],rows.map(x=>x.iso)),added=calendarFor(city,rows.map(x=>x.iso));
   for(const {iso,optional,source,url} of rows){
     count.dates++;assert(!set.has(iso),city+iso);set.add(iso);
     const date=new Date(iso);
     assert.equal(date.toISOString().slice(0,10),iso);
     assert.equal(date.getUTCFullYear(),year);
     const wd=![0,6].includes(date.getUTCDay());
     assert(source&&/^https?:\/\//.test(url),city+iso);
     assert.equal(cal(iso),optional&&wd,city+iso);
     assert.equal(added(iso),false,city+iso);
     assert.equal(removed(iso),wd,city+iso);
   }
 }
 assert.equal(count.automatic+count.suggestionsOnly+count.noLocal,cidades.length);
}
console.log('Calendários por ano',totals);
const local=(city,iso)=>calendarFor(city).entries(iso).some(x=>x.iso===iso&&!x.optional&&x.kind==='Municipal');
for(const [city,iso,expected] of [
 ['Maringá - PR','2026-05-11',false],['Maringá - PR','2027-05-10',true],['Maringá - PR','2028-05-08',false],['Maringá - PR','2028-05-10',true],
 ['Ouro Preto do Oeste - RO','2026-06-15',true],['Ouro Preto do Oeste - RO','2026-06-16',false],
 ['Colorado do Oeste - RO','2026-06-15',true],['Colorado do Oeste - RO','2026-06-16',false],
 ['Vale do Paraíso - RO','2026-06-25',true],['Vale do Anari - RO','2028-06-23',true],
 ['Joaçaba - SC','2026-08-24',true],['Joaçaba - SC','2026-08-25',false],
 ['Caçador - SC','2026-03-23',true],['Caçador - SC','2026-03-25',false],
 ['Barueri - SP','2026-03-26',false],['Taubaté - SP','2026-04-22',false],['Guaratinguetá - SP','2026-04-22',false],
 ['Taubaté - SP','2026-12-05',false],['Paulínia - SP','2026-06-27',false],['Paulínia - SP','2028-06-23',true],
 ['Brejo Alegre - SP','2028-06-23',true],['Andradina - SP','2026-08-06',false]
])assert.equal(local(city,iso),expected,city+iso);
// Calendário bancário nacional ANBIMA. Validação de cada dia contra a lista publicada.
const nationalCheck=[
  {
    "y": 2026,
    "dates": [
      "2026-01-01",
      "2026-02-16",
      "2026-02-17",
      "2026-04-03",
      "2026-04-21",
      "2026-05-01",
      "2026-06-04",
      "2026-09-07",
      "2026-10-12",
      "2026-11-02",
      "2026-11-15",
      "2026-11-20",
      "2026-12-25"
    ],
    "du": 249,
    "source": "https://www.anbima.com.br/feriados/fer_nacionais/2026.asp"
  },
  {
    "y": 2027,
    "dates": [
      "2027-01-01",
      "2027-02-08",
      "2027-02-09",
      "2027-03-26",
      "2027-04-21",
      "2027-05-01",
      "2027-05-27",
      "2027-09-07",
      "2027-10-12",
      "2027-11-02",
      "2027-11-15",
      "2027-11-20",
      "2027-12-25"
    ],
    "du": 251,
    "source": "https://www.anbima.com.br/feriados/fer_nacionais/2027.asp"
  }
];
for(const {y,dates,du} of nationalCheck){
 const cal=calendarFor('',[],dates);let n=0;
 for(let d=Date.UTC(y,0,1);d<Date.UTC(y+1,0,1);d+=86400000){
   const day=new Date(d),iso=day.toISOString().slice(0,10);
   const wd=![0,6].includes(day.getUTCDay())&&!dates.includes(iso);
   assert.equal(cal(iso),wd,iso);if(wd)n++;
 }
 assert.equal(n,du);
}
console.log('Calendários OK · 5.571 praças em três anos e 730 datas bancárias nacionais.');
