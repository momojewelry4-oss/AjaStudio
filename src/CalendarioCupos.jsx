
import { useState } from 'react';
import './Calendario.css';
import {
  aClave,
  deClave,
  esDiaDeTrabajo,
  fechaDeEntrega,
  hoy,
  textoFecha,
} from './fechas';

const NOMBRES_DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const FIN_CALENDARIO = new Date(2027, 11, 1);

// Próximo día hábil (el mismo día si ya es hábil)
function proximoDiaHabil(fecha, bloqueados) {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  for (let i = 0; i < 60 && !esDiaDeTrabajo(d, bloqueados); i += 1) {
    d.setDate(d.getDate() + 1);
  }
  return d;
}

function CalendarioEntrega({ minima, dias, bloqueados, elegida, onElegir }) {
  const hoyFecha = hoy();
  const primera = minima || fechaDeEntrega(hoyFecha, dias, bloqueados);

  const [mes, setMes] = useState(
    () => new Date(hoyFecha.getFullYear(), hoyFecha.getMonth(), 1)
  );

  const mesActual = new Date(hoyFecha.getFullYear(), hoyFecha.getMonth(), 1);
  const mesLimite = mesActual>FIN_CALENDARIO?mesActual:FIN_CALENDARIO;
  const meses = [];
  for(let m=mesActual;m<=mesLimite;m=new Date(m.getFullYear(),m.getMonth()+1,1)) meses.push(m);

  const puedeIrAtras = mes > mesActual;
  const puedeIrAdelante = mes < mesLimite;



  // Celdas del mes (la semana empieza en lunes)
  const primerDia = new Date(mes.getFullYear(), mes.getMonth(), 1);
  const huecos = (primerDia.getDay() + 6) % 7;
  const diasDelMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();

  const celdas = [];
  for (let i = 0; i < huecos; i += 1) celdas.push(null);
  for (let d = 1; d <= diasDelMes; d += 1) {
    celdas.push(new Date(mes.getFullYear(), mes.getMonth(), d));
  }

  const claveHoy = aClave(hoyFecha);
  const clavePrimera = aClave(primera);

  // La fecha elegida solo deja de valer si ya pasó o quedó bloqueada
  const elegidaFecha = elegida ? deClave(elegida) : null;
  const elegidaValida =
    elegidaFecha && elegidaFecha >= hoyFecha && !bloqueados.has(elegida);

  // ¿La fecha elegida cae en día no hábil (sábado, domingo o festivo)?
  const elegidaNoHabil = Boolean(
    elegidaValida && !esDiaDeTrabajo(elegidaFecha, bloqueados)
  );
  const elegidaAntesDePrimera = Boolean(elegidaValida && elegidaFecha < primera);

  // Tentativa = antes de la primera fecha posible, o día no hábil
  const elegidaTentativa = elegidaNoHabil || elegidaAntesDePrimera;
  const elegidaSegura = Boolean(elegidaValida && !elegidaTentativa);

  // Fecha segura: el próximo día hábil, nunca antes de la primera fecha posible
  const fechaSegura = elegidaValida
    ? proximoDiaHabil(elegidaFecha > primera ? elegidaFecha : primera, bloqueados)
    : primera;

  function irAMesDe(fecha) {
    setMes(new Date(fecha.getFullYear(), fecha.getMonth(), 1));
  }

  // Cualquier día disponible se puede elegir. Si es antes de la primera
  // fecha posible o cae en día no hábil, queda como tentativa.
  function elegirDia(fecha) {
    onElegir(aClave(fecha));
  }

  function usarFechaSegura() {
    onElegir(aClave(fechaSegura));
    irAMesDe(fechaSegura);
  }

  function quitarFecha() {
    onElegir('');
  }

  return (
    <div className="cal" id="calendario-entrega">
      <span className="eyebrow">¿PARA CUÁNDO LO NECESITAS?</span>

      <p className="cal-primera">
        Primera fecha estimada de preparación:
        <strong> {textoFecha(primera)}</strong>
      </p>

      <div className="cal-cabecera">
        <button
          type="button"
          onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))}
          disabled={!puedeIrAtras}
          aria-label="Mes anterior"
        >
          ‹
        </button>

        <select aria-label="Mes y año" value={aClave(mes)} onChange={e=>setMes(deClave(e.target.value))}>
          {meses.map(m=><option key={aClave(m)} value={aClave(m)}>{m.toLocaleDateString('es-CO',{month:'long',year:'numeric'})}</option>)}
        </select>

        <button
          type="button"
          onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))}
          disabled={!puedeIrAdelante}
          aria-label="Mes siguiente"
        >
          ›
        </button>
      </div>

      <div className="cal-grid">
        {NOMBRES_DIAS.map((n, i) => (
          <span className="cal-semana" key={`${n}-${i}`}>
            {n}
          </span>
        ))}

        {celdas.map((fecha, i) => {
          if (!fecha) return <span key={`vacio-${i}`} />;

          const clave = aClave(fecha);
          const esPasado = fecha < hoyFecha;
          const bloqueado = bloqueados.has(clave);
          const noHabil = !bloqueado && !esDiaDeTrabajo(fecha, bloqueados);
          const antesDePrimera = !esPasado && fecha < primera;

          const clases = ['cal-dia'];
          if (esPasado) clases.push('pasado');
          if (bloqueado) clases.push('bloqueado');
          if (noHabil) clases.push('no-habil');
          if (antesDePrimera) clases.push('temprano');
          if (clave === claveHoy) clases.push('hoy');
          if (clave === clavePrimera) clases.push('primera');
          if (elegidaValida && clave === elegida) {
            clases.push('elegido');
            if (elegidaTentativa) clases.push('tentativo');
          }

          let ayuda = textoFecha(fecha);
          if (bloqueado) ayuda += ' · agenda llena';
          else if (clave === clavePrimera) ayuda += ' · primera fecha estimada';
          else if (noHabil && !esPasado) ayuda += ' · día no hábil (quedaría tentativa)';
          else if (antesDePrimera) ayuda += ' · fecha tentativa (sin garantía)';

          return (
            <button
              type="button"
              key={clave}
              className={clases.join(' ')}
              disabled={esPasado || bloqueado}
              onClick={() => elegirDia(fecha)}
              title={ayuda}
              aria-label={ayuda}
              aria-pressed={elegidaValida && clave === elegida ? true : undefined}
            >
              {fecha.getDate()}
            </button>
          );
        })}
      </div>

      <div className="cal-leyenda">
        <span><i className="l-primera" /> Primera fecha estimada</span>
        <span><i className="l-elegido" /> Tu fecha</span>
        <span><i className="l-tentativo" /> Tentativa</span>
        <span><i className="l-bloqueado" /> Agenda llena</span>
      </div>

      {/* RESPUESTAS */}
      {elegidaTentativa && (
        <div className="cal-aviso mal" role="status">
          <p>
            {elegidaNoHabil ? (
              <>
                El <strong>{textoFecha(elegidaFecha)}</strong> no es día hábil
                (no entregamos sábados, domingos ni festivos). Queda como fecha
                tentativa: la tendremos en cuenta y haremos todo lo posible por
                acercarnos, pero no podemos asegurarla.
              </>
            ) : (
              <>
                Para el <strong>{textoFecha(elegidaFecha)}</strong> es muy
                justo: tendremos tu fecha en cuenta y haremos todo lo posible
                por acercarnos, pero no podemos asegurarla.
              </>
            )}{' '}
            La fecha estimada de preparación es el{' '}
            <strong>{textoFecha(fechaSegura)}</strong>, según la agenda del taller.
            El transporte requiere tiempo adicional.
          </p>
          <div className="cal-acciones">
            <button type="button" onClick={usarFechaSegura}>
              Usar fecha estimada
            </button>
            <button type="button" className="secundario" onClick={quitarFecha}>
              Quitar fecha
            </button>
          </div>
        </div>
      )}

      {elegidaSegura && (
        <div className="cal-aviso bien" role="status">
          <p>
            Fecha deseada: 
            <strong>{textoFecha(elegidaFecha)}</strong>. La entrega depende del pago confirmado y el transporte.
          </p>
          <button type="button" onClick={quitarFecha}>
            Quitar fecha
          </button>
        </div>
      )}

      {!elegida && (
        <p className="cal-ayuda">
          Si es para un regalo o un cumpleaños, toca el día en que lo
          necesitas. Es opcional. Si lo necesitas antes de la primera fecha
          estimada, o en sábado, domingo o festivo, también puedes elegir ese
          día: lo tendremos en cuenta aunque no podamos asegurarlo.
        </p>
      )}
    </div>
  );
}

export default CalendarioEntrega;