import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const window={};
const ctx=vm.createContext({window});
for(const name of ['listings','land-check','land-panel','import'])new vm.Script(fs.readFileSync('web/'+name+'.js','utf8')).runInContext(ctx);
const x=window.landCheck,d=window.LAND;
const num='00:00:0000000:1',other='00:00:0000000:2';
const agri=x.categories.agri,settled=x.categories.settlement;
const row={id:90,purpose:'ИЖС',cad:num,gas:'Уточнить',water:'Уточнить'};
const date='2024-03-05';
const proof={source:'egrn',cad:num,category:settled,vri:'2.1',date};
for(const [category,vri,state] of [
 [settled,'Для индивидуального жилищного строительства','izhs'],
 [settled,'ИЖС','izhs'],[settled,'2.1','izhs'],[settled,'2.1.1','review'],
 [settled,'ИЖС 13.1','review'],[settled,'1.16, 2.1','review'],[settled,'2.1 и 13.1','review'],
 [agri,'2.1','review'],[agri,'13.2','review'],[agri,'Садоводство','review'],
 [agri,'Ведение садоводства','review'],[agri,'','unknown'],['','ИЖС','review'],
 [agri,'ЛПХ','review'],[settled,'2.2','review'],[agri,'Ведение личного подсобного хозяйства на полевых участках','stop'],
 [agri,'1.16','stop'],[settled,'13.1','stop'],[agri,'Ведение огородничества','stop'],
 [agri,'Для сельскохозяйственного производства','stop'],[agri,'1.5','stop'],
 [settled,'Основные виды разрешённого использования 2.1, 2.2','review'],
 [agri,'ВРИ не установлен','review']]){
  assert.equal(x.judge(category,vri).state,state,vri);
}
const single='Кадастровый номер: '+num+'\nКатегория земель: '+settled+'\nВиды разрешенного использования: 2.1\nТерриториальная зона: Ж-1';
assert.equal(x.parse(single).vri,'2.1');
assert.equal(x.parse(single,num).zone,'Ж-1');
assert.equal(x.parse(single.replace(': 2.1',':\n2.1')).vri,'2.1');
assert.throws(()=>x.parse(single,other),/не совпадает/);
assert.throws(()=>x.parse(single+'\nКадастровый номер: '+other),/несколько/);
assert.throws(()=>x.parse('Каталог. Основные виды разрешенного использования для зоны Ж1. Примеры ВРИ 2.1, 2.2'),/Не найдены/);
assert.throws(()=>x.parse('Только адрес'),/Не найдены/);
const feature=(cad,vri)=>({type:'Feature',properties:{options:{cad_num:cad,category_type:settled,permitted_use_established_by_document:vri}}});
const multi=JSON.stringify({type:'FeatureCollection',features:[feature(num,'2.1'),feature(other,'13.1')]});
assert.equal(x.parse(multi,num).vri,'2.1');assert.equal(x.parse(multi,other).vri,'13.1');
assert.throws(()=>x.parse(multi),/Выберите один/);
assert.equal(x.parseBatch(multi,[num]).length,1);
assert.equal(x.parseBatch(multi,[num,other]).length,2);
assert.equal(x.parseBatch(single,[other]).length,0);
assert.equal(x.numberFromAd({text:'участок, кадастровый номер '+num}),num);
assert.equal(x.numberFromAd({text:'кадастровый номер здания '+num}),'');
assert.equal(x.numberFromAd({text:'кадастровые номера '+num+' и '+other}),'');
assert.equal(x.cadOf('00 : 00 : 0000000 : 1'),num);
assert.equal(x.cadOf('000:1:10:1'),'');
assert.equal(x.screening(row,proof).land.state,'izhs');
assert.equal(x.screening(row,{...proof,source:'manual'}).land.state,'review');
assert.equal(x.screening(row,{...proof,cad:''}).land.state,'review');
assert.equal(x.screening(row,{...proof,vri:'13.1'}).mismatch,true);
assert.equal(x.screening(row,null).land.state,'unknown');
assert.equal(x.screening(d.cards[0],{source:'manual',category:settled}).land.state,'unknown');
for(const [key,value,expected] of [['gas','Газ по границе','near'],['gas','Высокое давление по границе','risk'],['gas','По программе','plan'],['gas','Возможно подключение','option'],['gas','Газ в доме','claim'],['water','Колодец','local'],['water','Скважина','local'],['water','Центральная','listed'],['water','Заведена','untyped'],['water','Возможно подключение','option']])
 assert.equal(x.adNetwork({[key]:value},key),expected,value);
for(const [key,text,expected] of [
 ['gas','Газ по границе.','near'],['gas','Газа нет.','no'],['gas','Газ по программе.','plan'],
 ['gas','Магазины и газон на участке.','unknown'],['water','Вода из колодца.','local'],
 ['water','Центральная вода проходит по границе.','near'],['water','Возможность подключения центрального водоснабжения.','option']
])assert.equal(x.adNetwork({text},key),expected,text);
const net={gas:{state:'act',date},water:{state:'tu',date,until:'2026-01-01'}};
const both={gasRule:'doc',waterRule:'doc'};
assert(x.match(x.screening(row,{...proof,...net},'2025-12-31'),both));
assert(!x.match(x.screening(row,{...proof,...net},'2026-01-02'),both));
assert(!x.match(x.screening(row,{...proof,...net},'2025-12-31'),{waterRule:'act'}));
assert(x.match(x.screening(row,{...proof,...net},'2025-12-31'),{gasRule:'act'}));
assert(!x.match(x.screening({...row,gas:'У границы'},{...proof,gas:{state:'denied',date}}),{gasRule:'available'}));
assert(!x.match(x.screening({water:'Скважина'}),{waterRule:'available'}));
assert.equal(d.cards.filter(r=>x.match(x.screening(r),{landRule:'stop'})).length,2);
assert.equal(d.cards.filter(r=>x.match(x.screening(r),{landRule:'eligible',gasRule:'available',waterRule:'available'})).length,6);
const offer=window.landImport.readPage(fs.readFileSync('tests/sample.html','utf8'))[0];
const imported=window.landImport.selection({...offer,cadastralNumber:num,land:{...offer.land,category:agri,permittedUse:'13.1'}},d.center);
assert.equal(imported.cad,num);
assert.equal(x.screening(imported).land.state,'review');
console.log('OK · land use, network evidence, dates, cadastral matches, text and JSON import');
