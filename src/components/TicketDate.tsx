import { dateParts } from "../services/format";

/** Canhoto do ingresso: dia grande, mês e dia da semana. */
function TicketDate({ date }: { date: string }) {
  const { day, month, weekday, year } = dateParts(date);
  // data quebrada não vira atributo dateTime, que leitores de tela leriam como está
  const valid = day !== "";

  return (
    <time
      className="ticket-date"
      dateTime={valid ? date.slice(0, 10) : undefined}
    >
      <span>{weekday}</span>
      <strong>{day}</strong>
      <span>
        {month} {year}
      </span>
    </time>
  );
}

export default TicketDate;
