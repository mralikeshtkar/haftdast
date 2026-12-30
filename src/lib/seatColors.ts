/** One fixed colour per seat, shared by everyone at the table: avatar ring, played-card border, chat name. */
export const SEAT_COLORS = ["#e3b341", "#2bb3a3", "#b48cff", "#ff8a65"];
export const seatColor = (seat: number) => SEAT_COLORS[seat % SEAT_COLORS.length];
