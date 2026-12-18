import test from 'node:test';
import assert from 'node:assert/strict';
import { TRAMOS, tramoEn, alinearVelas, alinearVolumen, volumen1h, serieSuma, serieCociente, normaliza100, alinearDiarias, cayeronJuntos, movimiento1h, calcularPR, extenderRecorrido, ventanaRecorrido, mechasDeVelas, mechasDeCurvas, numeroCicloDeApertura, crucesDelRegistro, cortesDeCiclos, curvasDeCiclos } from '../mercado/fondos/monitor-sox/monitor-sox.mjs';

test('tramos: ocho, continuos de 20:00 a 20:00', () => {
  assert.equal(TRAMOS.length, 8);
  assert.equal(TRAMOS[0].desde, 20);
  assert.equal(TRAMOS[TRAMOS.length - 1].hasta, 44);
  for (let i = 1; i < TRAMOS.length; i++) assert.equal(TRAMOS[i].desde, TRAMOS[i - 1].hasta);
});

test('tramoEn: la noche de Asia cruza medianoche', () => {
  assert.equal(tramoEn(21).nombre, 'Asia');
  assert.equal(tramoEn(0.5).nombre, 'Asia');
  assert.equal(tramoEn(2).nombre, 'Cierre de Asia');
  assert.equal(tramoEn(7.5).nombre, 'Premercado');
  assert.equal(tramoEn(11).nombre, 'Nueva York, mañana');
  assert.equal(tramoEn(18).nombre, 'Extendido');
});

const vela = (t, cierre) => [t, '0', '0', '0', String(cierre), '0', 0, '0', 0, '0', '0'];

test('alinearVelas: une por instante de apertura y descarta las que no tienen par', () => {
  const kl = [vela(1000, 40), vela(2000, 42), vela(3000, 41)];
  const ks = [vela(2000, 50), vela(3000, 51), vela(4000, 49)];
  const puntos = alinearVelas(kl, ks);
  assert.deepEqual(puntos.map((p) => p.t), [2000, 3000]);
  assert.deepEqual(puntos.map((p) => [p.l, p.s]), [[42, 50], [41, 51]]);
});

test('suma y cociente: los activos virtuales, vela a vela', () => {
  const puntos = [{ t: 1, l: 40, s: 50 }, { t: 2, l: 42, s: 49 }];
  assert.deepEqual(serieSuma(puntos).map((p) => p.v), [90, 91]);
  assert.deepEqual(serieCociente(puntos).map((p) => p.v), [0.8, 42 / 49]);
});

test('normaliza100: el primer punto de la ventana es la base', () => {
  const norm = normaliza100([{ t: 1, v: 40 }, { t: 2, v: 42 }, { t: 3, v: 38 }]);
  assert.deepEqual(norm.map((p) => p.v), [100, 105, 95]);
  assert.deepEqual(normaliza100([]), []);
});

const dia = (t, a, c) => [t, String(a), '0', '0', String(c), '0', 0, '0', 0, '0', '0'];

test('alinearDiarias: une por día con apertura y cierre de cada uno', () => {
  const dl = [dia(1000, 40, 42), dia(2000, 42, 41)];
  const ds = [dia(2000, 50, 48), dia(3000, 48, 49)];
  const dias = alinearDiarias(dl, ds);
  assert.equal(dias.length, 1);
  assert.deepEqual([dias[0].aperturaL, dias[0].cierreL, dias[0].aperturaS, dias[0].cierreS], [42, 41, 50, 48]);
});

test('cayeronJuntos: solo los días con los dos cierres a la baja, con el cambio de la suma', () => {
  const dias = [
    { t: 1000, aperturaL: 40, cierreL: 42, aperturaS: 50, cierreS: 48 }, // normal: L sube, S baja
    { t: 2000, aperturaL: 42, cierreL: 40, aperturaS: 48, cierreS: 47 }, // los dos caen
    { t: 3000, aperturaL: 40, cierreL: 41, aperturaS: 47, cierreS: 48 }, // los dos suben: no cuenta
  ];
  const juntos = cayeronJuntos(dias);
  assert.equal(juntos.length, 1);
  assert.equal(juntos[0].t, 2000);
  assert.ok(juntos[0].cambioL < 0 && juntos[0].cambioS < 0);
  assert.ok(Math.abs(juntos[0].cambioSuma - ((40 + 47) / (42 + 48) - 1) * 100) < 1e-9);
});


test('movimiento 1 h: 72 h, una hora de arranque y solo velas cerradas', () => {
  const m = 60000, fin = 4500 * m;
  const velas = Array.from({ length: 4501 }, (_, i) => ({ t: i * m, l: i % 2 ? Math.exp(0.02) : 1, s: 1 }));
  velas.at(-1).l = 10;
  const datos = movimiento1h(velas, fin + 2500);
  assert.equal(datos.length, 4321);
  assert.equal(datos[0].t, fin - 4320 * m);
  assert.equal(datos.at(-1).t, fin);
  assert.ok(datos.every(p => Math.abs(p.v - 2) < 1e-10));
  const sinUnMinuto = movimiento1h(velas.filter(p => p.t !== fin - 5 * m), fin);
  assert.equal(sinUnMinuto.at(-1).t, fin - 5 * m);
});

test('PR del tramo arranca en −0,4 en el cruce real, corre sobre el eje y vuelve a −0,4 al cruzar', () => {
  const m = 60000, cruce = 1000 * m, p0 = 30.81;
  const fila = (t, l, s, c, ancho = 1.05) => ({ t, l, s, r: l / s, c, vu: ancho, vl: 1 / ancho });
  const ancla = { pos: 1, p0, t: cruce };
  const datos = [
    fila(cruce, p0, p0 / 1.01, 1),
    fila(cruce + m, p0 * 1.02, p0 * 1.02 / 1.01, 1.01),
    fila(cruce + 2 * m, p0 * 1.03, p0 * 1.03 / 1.02, 1.02),
  ];
  const serie = calcularPR(datos, ancla);
  assert.equal(serie.serie[0].t, cruce);
  assert.ok(serie.serie.length > 0, 'la serie existe aunque el cruce sea anterior a la ventana');
  assert.ok(Math.abs(serie.serie[0].pr + 0.4) < 1e-9, 'en el cruce la PR es solo la fricción: −0,4');
  assert.ok(serie.serie[1].pr > serie.serie[0].pr, 'la PR crece con el precio de la ficha que se tiene');
  assert.ok(Math.abs(serie.serie.at(-1).pr - 2.6) < 1e-8, 'PR = 3 % de precio menos los 0,4 de fricción');
  serie.serie.forEach((p, i) => {
    assert.ok(Math.abs(p.v - datos[i].c * (1 + p.pr / 100)) < 1e-9, 'la línea es eje × (1 + PR/100)');
    assert.ok(p.v <= datos[i].c * 1.05, 'la PR se queda dentro de la banda fija y no abre la escala');
  });
  assert.equal(serie.ancla.t, cruce, 'conserva el cruce real de la posición activa');
  assert.equal(serie.ancla.pos, 1);

  const trasUnCruce = [
    fila(cruce + 2 * m, p0 * 1.03, p0 * 1.03 / 1.01, 1.01, 1.05),
    fila(cruce + 3 * m, p0 * 1.04, p0 * 1.04 / 0.97, 1.02, 1.05),
    fila(cruce + 4 * m, p0 * 1.02, p0 * 1.02 / 1.02, 1.03, 1.06),
  ];
  const recalc = calcularPR(trasUnCruce, ancla);
  assert.equal(recalc.ancla.t, cruce + 3 * m, 'cambia de tramo solo al cruzar la banda fija');
  assert.equal(recalc.ancla.pos, -1);
  assert.ok(Math.abs(recalc.ancla.p0 - (p0 * 1.04 / 0.97)) < 1e-9, 'el cruce nuevo ancla en el precio de esa vela');
  assert.ok(Math.abs(recalc.serie[1].pr + 0.4) < 1e-9, 'en el cruce nuevo la PR vuelve a −0,4, no se suma el tramo cerrado');
  assert.equal(recalc.cruces.length, 1, 'el cruce queda anotado para el recorrido semestral');
  assert.equal(recalc.cruces[0].t, cruce + 3 * m);
  assert.equal(recalc.cruces[0].pos, -1);
  assert.ok(Math.abs(recalc.cruces[0].pr - 3.6) < 1e-8, 'anota lo que dejó el tramo al cerrarse, valorado en la vela del cruce');
});

test('el recorrido semestral suma el tramo cerrado y deja el punto vivo del tramo en curso', () => {
  const base = [[1000, 166.3]];
  const serie = [{ t: 2000, pr: 1.6 }, { t: 3000, pr: 2.4 }];
  const cruces = [{ t: 2500, pr: 10.8, pos: -1 }];
  assert.deepEqual(extenderRecorrido(base, serie, cruces, 4000), [[1000, 166.3], [2500, 177.1], [4000, 179.5]]);
});

test('el recorrido no vuelve a sumar lo que ya viene horneado en la base', () => {
  const base = [[1000, 166.3], [2500, 177.1]];
  const serie = [{ t: 3000, pr: 2.4 }];
  const cruces = [{ t: 2500, pr: 10.8, pos: -1 }, { t: 2800, pr: 4, pos: 1 }];
  assert.deepEqual(extenderRecorrido(base, serie, cruces, 4000), [[1000, 166.3], [2500, 177.1], [2800, 181.1], [4000, 183.5]]);
});

test('cada ventana mide el acumulado desde cero y ajusta sus propias velas', () => {
  const rec = [[1, 100], [2, 110], [3, 104], [4, 118]];
  // la ventana son n ciclos cerrados y el que corre, y siempre termina en el último punto (15-dic-2026)
  const v = ventanaRecorrido(rec, 2);
  assert.equal(v.serie.length, 4, 'dos ciclos cerrados y el que corre son cuatro puntos');
  assert.equal(v.serie[0][1], 0, 'el primer punto de la ventana vale 0');
  assert.equal(v.serie[1][1], 10, 'el primer cierre deja la ventana en +10 desde el cero');
  assert.equal(v.serie[2][1], 4, 'el segundo la deja en +4');
  assert.equal(v.serie[3][1], 18, 'y el que corre, en +18');
  assert.deepEqual(v.velas.map((x) => x.cuerpo), [10, -6, 14]);
  assert.equal(v.desde, 0, 'con cuatro puntos y dos ciclos cerrados, la ventana arranca en el primero');
  // la mecha llega relativa a la apertura de su tramo: -9 por debajo y +8 por encima
  const conMecha = ventanaRecorrido(rec, 2, [[0, 0], [0, 0], [-9, 8], [0, 0]]);
  // la mecha se usa tal cual (ya relativa) y se estira hasta el cuerpo, que llega a 14
  assert.deepEqual([conMecha.velas[2].min, conMecha.velas[2].max], [-9, 14], 'la mecha se usa tal cual y nunca deja el cuerpo afuera');
});

test('ventanaRecorrido: cada vela lleva la mecha de su propio tramo', () => {
  const t = (m) => 1_700_000_000_000 + m * 60_000;
  const rec = [[t(0), 0], [t(10), 5], [t(20), 3]];
  // la mecha va relativa a la apertura de su tramo, por tramo desde el primero: [tramo 1, tramo 2]
  const mechas = [[-2, 7], [-1, 1]];
  const v = ventanaRecorrido(rec, 1, mechas);
  assert.equal(v.desde, 0);
  assert.equal(v.velas.length, 2, 'un ciclo cerrado y el que corre son dos velas');
  assert.equal(v.velas[0].cuerpo, 5);
  assert.deepEqual([v.velas[0].min, v.velas[0].max], [-2, 7], 'la primera vela lleva la mecha de su propio tramo');
  assert.equal(v.velas[1].cuerpo, -2);
  // la mecha nunca deja el cuerpo afuera: el mínimo baja hasta el cuerpo y el máximo se queda
  assert.equal(v.velas[1].min, -2);
  assert.equal(v.velas[1].max, 1);
});

test('mechasDeVelas: mínimo y máximo del precio real dentro de cada tramo', () => {
  const base = 1_700_000_000_000;
  const t = (m) => base + m * 60_000;
  const rec = [[t(0), 0], [t(10), 5], [t(20), 3]];
  const velas = [];
  for (let m = 0; m <= 20; m++) velas.push({ t: t(m), l: 100, s: 200 });
  const pon = (m, campo, v) => { velas.find((x) => x.t === t(m))[campo] = v; };
  // la ficha que se tenía en cada tramo es la que reproduce el resultado que ya está en la serie
  for (let m = 10; m <= 20; m++) pon(m, 'l', 105.4);
  pon(10, 'l', 105.4);      // (105,4/100 − 1)·100 − 0,4 = +5, el cierre del tramo 1
  pon(20, 'l', 103.7136);   // (103,7136/105,4 − 1)·100 − 0,4 = −2, el cierre del tramo 2
  pon(4, 'l', 98);          // el mínimo del tramo 1
  pon(15, 'l', 102.1326);   // el mínimo del tramo 2
  const m = mechasDeVelas(rec, velas);
  const pr = (v, p0) => +((v / p0 - 1) * 100 - 0.4).toFixed(2);
  assert.equal(m.length, 2);
  // relativas a la apertura de su tramo, como la tabla horneada
  assert.equal(m[0][0], pr(98, 100));
  assert.equal(m[0][1], pr(105.4, 100));
  assert.equal(m[1][0], pr(102.1326, 105.4));
  assert.equal(m[1][1], pr(105.4, 105.4));
  // fuera de la ventana de velas no hay dato: ahí manda la tabla horneada
  assert.equal(mechasDeVelas(rec, velas.slice(12))[0], null);
});

test('los cruces del registro son los únicos: la página les pone precio y no los busca', () => {
  const m = 60000, t0 = 1000 * m;
  const velas = [
    { t: t0, l: 30, s: 60 },
    { t: t0 + m, l: 31, s: 59 },
    { t: t0 + 2 * m, l: 30.6, s: 59.5 },
  ];
  const nube = [
    { vela: t0, a: 'verde' },
    { vela: t0 + m, a: 'roja' },
    { vela: t0 + 2 * m, a: 'verde' },
  ];
  const cruces = crucesDelRegistro(nube, velas);
  assert.deepEqual(cruces.map((c) => [c.t, c.pos]), [[t0, 1], [t0 + m, -1], [t0 + 2 * m, 1]]);
  assert.deepEqual(cruces.map((c) => c.p0), [30, 59, 30.6], 'el precio de la ficha en la vela del cruce');
  // lo que dejó el tramo que se cierra: la ficha que se tenía, valorada en la vela del cruce, menos la fricción
  assert.equal(cruces[1].pr, +(((31 / 30 - 1) * 100 - 0.4).toFixed(2)), 'cierra el tramo verde con el precio del verde en esa vela');
  assert.equal(cruces[2].pr, +(((59.5 / 59 - 1) * 100 - 0.4).toFixed(2)), 'y el rojo, con el precio del rojo');
  assert.deepEqual(crucesDelRegistro(null, velas), [], 'sin registro no hay cruces inventados');
  assert.deepEqual(crucesDelRegistro([{ vela: 'x', a: 'verde' }], velas), [], 'lo que no es una vela no entra');
});

test('la tabla se concilia con el registro por la vela del cruce, no por cercanía', () => {
  const m = 60000, t = (k) => 1000 * m + k * m;
  const tabla = { tramos: [{ t: t(0), zona: 'verde', p0: 10, pr: [0], dur: 1 }, { t: t(10), zona: 'roja', p0: 11, pr: [0], dur: 1 }] };
  // el registro trae el mismo cruce en la misma vela y uno nuevo después
  const iguales = cortesDeCiclos(tabla, [{ t: t(0), pos: 1 }, { t: t(10), pos: -1 }, { t: t(20), pos: 1, p0: 12 }]);
  assert.deepEqual(iguales.map((c) => [c.t0, c.zona]), [[t(0), 'verde'], [t(10), 'roja'], [t(20), 'verde']]);
  assert.equal(iguales.length, 3, 'el cruce que la tabla ya tenía no se duplica');
  // otra entrada roja no cambia el tramo; una verde sí, aunque haya pasado solo una vela
  const desfasado = cortesDeCiclos(tabla, [{ t: t(11), pos: -1 }]);
  assert.deepEqual(desfasado.map((c) => [c.t0, c.zona]), [[t(0), 'verde'], [t(10), 'roja']]);
  assert.deepEqual(cortesDeCiclos(tabla, [{t:t(11), pos:1}]).at(-1).t0, t(11));
  // sin registro manda la tabla tal cual
  assert.equal(cortesDeCiclos(tabla, []).length, 2);
});

test('un ciclo de una vela no se dibuja como ciclo aparte si el registro no lo abre', () => {
  const m = 60000, t = (k) => 1000 * m + k * m;
  const tabla = { paso: 1, friccion: 0.4, tramos: [{ t: t(0), zona: 'verde', p0: 10, pr: [0], dur: 1 }, { t: t(10), zona: 'roja', p0: 11, pr: [0], dur: 1 }] };
  const velas = [];
  for (let k = 0; k <= 30; k++) velas.push({ t: t(k), l: 10 + k * 0.1, s: 20 - k * 0.1 });
  // el registro confirma los dos cruces de la tabla: dos ciclos, el segundo en curso
  const ciclos = curvasDeCiclos(tabla, velas, { cruces: [{ t: t(0), pos: 1 }, { t: t(10), pos: -1 }] }, t(30));
  assert.equal(ciclos.length, 2);
  assert.deepEqual(ciclos.map((c) => c.abierto), [false, true]);
  assert.equal(ciclos[0].t1, t(10));
});

test('la mecha exige la misma apertura y cierre; solo toma los extremos de esa curva', () => {
  const rec = [[100,0],[200,-2.62],[300,38.44]];
  const bien = {t0:100,t1:200,pts:[[0,-0.4],[1,5.43],[2,-2.62]]};
  const larga = {t0:200,t1:400,pts:[[0,-0.4],[1,35.42],[2,-0.37]]};
  assert.deepEqual(mechasDeCurvas(rec,[bien,larga]),[[-2.62,5.43],null,null]);
  assert.equal(ventanaRecorrido(rec,30,mechasDeCurvas(rec,[bien,larga])).velas[0].max,5.43);
});

test('el cierre archivado en la vela de cruce no se pierde al casar el tramo', () => {
  const t=120000;
  const archivo={paso:1,tramos:[{t,zona:'verde',p0:10,pr:[-.4,1,-4.10],dur:2},{t:t+120000,zona:'roja',pr:[-.4,0],dur:1}]};
  const c=curvasDeCiclos(archivo,[],null,t+180000);
  assert.deepEqual(c[0].pts.at(-1),[2,-4.10]);
});

test('el ciclo en curso de las barras usa la misma numeración de la serie completa', () => {
  const base=[[0,0],[100,3],[200,6]];
  assert.equal(numeroCicloDeApertura(base,200),3);
  assert.equal(numeroCicloDeApertura(base,300,[{t0:200},{t0:300},{t0:300}]),4);
  assert.equal(numeroCicloDeApertura(base,400,[{t0:200},{t0:300},{t0:400}]),5);
  assert.equal(numeroCicloDeApertura(base,450,[{t0:200},{t0:300}]),null);
});

test('un ciclo que abre entre dos horneados se dibuja con el precio de entrada del cruce', () => {
  const m = 60000, t = (k) => 1000 * m + k * m;
  // la tabla horneada se quedó en el ciclo que corría: el cruce de la vela 10 llegó después y no está en ella
  const tabla = { paso: 1, friccion: 0.4, tramos: [{ t: t(0), zona: 'verde', p0: 10, pr: [0], dur: 1 }] };
  const velas = [];
  for (let k = 0; k <= 30; k++) velas.push({ t: t(k), l: 10, s: 20 });
  // sin precio de entrada en el cruce, el ciclo nuevo se caía y la gráfica seguía enseñando el anterior (18-dic-2026)
  const ciclos = curvasDeCiclos(tabla, velas, { cruces: [{ t: t(10), pos: -1 }] }, t(30));
  assert.equal(ciclos.length, 2, 'el ciclo nuevo se dibuja aunque el cruce llegue sin precio');
  assert.equal(ciclos.at(-1).t0, t(10));
  assert.equal(ciclos.at(-1).abierto, true, 'el que corre es el nuevo, no el anterior');
  assert.equal(ciclos[0].t1, t(10), 'y el anterior cierra en la vela del cruce');
  // calcularPR anota el precio de entrada de la ficha que se toma en cada cruce
  const fila = (tt, l, s) => ({ t: tt, l, s, r: l / s, c: 1, vu: 1, vl: 1 });
  const serie = calcularPR([fila(t(0), 10, 10), fila(t(1), 10, 10.5)], { pos: 1, p0: 10, t: t(0) });
  assert.equal(serie.cruces.length, 1);
  assert.equal(serie.cruces[0].pos, -1);
  assert.equal(serie.cruces[0].p0, 10.5, 'el cruce lleva el precio de entrada de la ficha nueva');
});

test('monto negociado: la hora que cierra en cada punto, en la misma ventana que el movimiento', () => {
  const m = 60000, t = (k) => 1000 * m + k * m;
  const ahora = t(300);
  const puntos = [];
  for (let k = 0; k <= 300; k++) puntos.push({ t: t(k), q: 10 });
  const v = volumen1h(puntos, ahora);
  assert.ok(v.length > 0, 'hay serie con tres horas de velas');
  assert.equal(v[0].v, 600, 'cada punto suma sus 60 velas de un dólar cada una');
  assert.equal(v.at(-1).t, ahora, 'el último punto es la hora que cierra ahora');
  assert.equal(v.at(-1).v, 600);
  // un hueco en las velas corta la serie: no se suma una hora que no está completa
  const conHueco = puntos.filter((p) => p.t !== t(150));
  const w = volumen1h(conHueco, ahora);
  assert.ok(!w.some((p) => p.t > t(150) && p.t <= t(211)), 'nada entre el hueco y la hora completa');
  assert.ok(w.some((p) => p.t === t(212)), 'y vuelve en cuanto la hora entera está');
  // el monto de cada vela es el de las dos fichas
  const velasL = [[t(0), 0, 0, 0, 1, 0, 0, 30], [t(1), 0, 0, 0, 1, 0, 0, 70]];
  const velasS = [[t(0), 0, 0, 0, 1, 0, 0, 5], [t(1), 0, 0, 0, 1, 0, 0, 25], [t(2), 0, 0, 0, 1, 0, 0, 9]];
  assert.deepEqual(alinearVolumen(velasL, velasS), [{ t: t(0), q: 35 }, { t: t(1), q: 95 }], 'las dos fichas sumadas y solo donde hay par');
});
