import { dateParts } from "../services/format";

/** Canhoto do ingresso: dia grande, mês e dia da semana. */
function TicketDate({ date }: { date: string }) {
  const { day, month, weekday, year } = dateParts(date);

  return (
    <time className="ticket-date" dateTime={date.slice(0, 10)}>
      <span>{weekday}</span>
      <strong>{day}</strong>
      <span>
        {month} {year}
      </span>
    </time>
  );
}

export default TicketDate;
