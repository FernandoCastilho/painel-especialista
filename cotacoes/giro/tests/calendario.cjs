/* global calendarFor, calendarioAnual, cidades */
process.chdir(require('node:path').join(__dirname,'../dist'));
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
for(let n of ['cidades','estados','locais','referencias','calendar'])vm.runInThisContext(fs.readFileSync(n+'.js','utf8'))
const tests=[
 ['Itu - SP','2026-02-02',false],['Itu - SP','2026-02-03',true],['Itu - SP','2027-02-02',false],
 ['Votorantim - SP','2026-12-07',true],['Votorantim - SP','2026-12-08',false],['Sorocaba - SP','2026-12-08',true],['Sorocaba - SP','2028-08-15',false],
 ['São Paulo - SP','2027-01-25',false],['São Paulo - SP','2026-07-09',false],['Rio de Janeiro - RJ','2026-01-20',false],
 ['Salto - SP','2026-09-08',false],['Piedade - SP','2026-05-20',false],['Itapetininga - SP','2026-11-05',false],
 ['Aimorés - MG','2026-09-18',true],['Aimorés - MG','2026-09-21',false],['Almenara - MG','2027-01-13',false],
 ['Xanxerê - SC','2026-02-27',true],['Xanxerê - SC','2026-03-06',false],['Brasília - DF','2026-11-30',false],['Curitiba - PR','2026-09-08',false],
 ['Piedade - SP','2027-05-20',false],['Itu - SP','2027-02-03',true],['Itu - SP','2027-02-03',false,['2027-02-03']]
];
for(const [city,date,value,extra=[]] of tests)assert.equal(calendarFor(city,extra)(date),value,city+date);
let annual=0;
for(const [city,spec] of Object.entries(calendarioAnual)){
 assert(cidades.includes(city),city)
 let cal=calendarFor(city)
 for(const [year,dates] of Object.entries(spec))for(const date of dates){
  const d=year+'-'+date;assert.equal(new Date(d).toISOString().slice(0,10),d);assert.equal(cal(d),false);annual++
 }
}
const cals = cidades.map(c=>calendarFor(c));console.log({tests:tests.length,annual,all:cidades.length,any:cals.filter(c=>c.hasLocal).length,annCities:Object.keys(calendarioAnual).length,byYear:[2026,2027,2028].map(y=>cals.filter(c=>c.hasLocalFor(y)).length)})
for(let c of ['Votorantim - SP','Itu - SP','Piedade - SP','Boituva - SP','Brasília - DF']){let f=calendarFor(c);console.log(c,f.summary('2026-01-01','2029-03-01'),f.descriptionFor(2026,2029))}
