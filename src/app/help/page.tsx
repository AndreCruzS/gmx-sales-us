// HELP — "After a PK", Bianca's SOP (1 Dec 2026) in the order of the cards, and
// how the cards behave. Words only: the templates for the e-mails are hers to
// write and are not here yet. Any signed-in member may read it. The way back is the nav bar's
// (it returns to wherever the person came from: Home, or Reps on the desk).

export default function HelpPage() {
  return (
    <article className="stack pt-2 help-page">
      <header>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">After a PK</h1>
        <p className="help-lead">
          A PK session is just the beginning. After every PK the work has three parts: the
          dealer, the distributor and marketing. Each part is a card, and every dealer you
          gave a PK to gets the three cards.
        </p>
      </header>

      <section className="help-part">
        <p className="t-meta">Card 1 · within 24 hours of the PK</p>
        <h2 className="t-section">Dealer</h2>
        <p>At the PK, identify two people:</p>
        <ul>
          <li>
            <strong>The decision maker.</strong> The owner, GM, branch manager or sales
            manager: the person who is in charge of purchasing, or can influence it. If they
            were not at the PK, ask our distribution partner who we need to convince.
          </li>
          <li>
            <strong>The legend.</strong> The person who will take the lead and drive Maximo
            sales. The one we want and need pushing for it.
          </li>
        </ul>
        <p>Then send two e-mails:</p>
        <ul>
          <li>
            <strong>To the decision maker.</strong> Reinforce the 4 steps of the Maximo
            program: everyday product, display, stock, product champion.
          </li>
          <li>
            <strong>To the legend.</strong> Keep the relationship going: schedule a visit,
            schedule a PK with their builders, keep in touch, ask about future projects.
          </li>
        </ul>
      </section>

      <section className="help-part">
        <p className="t-meta">Card 2 · at the end of the week, or after a blitz</p>
        <h2 className="t-section">Distributor</h2>
        <p>
          E-mail the distributor&rsquo;s sales rep and their manager. For each dealer you
          visited, say where the account stands and what the next steps are.
        </p>
      </section>

      <section className="help-part">
        <p className="t-meta">Card 3</p>
        <h2 className="t-section">Marketing</h2>
        <ul>
          <li>Register the dealer in the dealer portal.</li>
          <li>
            Once the dealer says yes to the program, turn on marketing support. If they need
            more before they order, schedule a meeting to present our marketing tools.
          </li>
        </ul>
      </section>

      <section className="help-part">
        <h2 className="t-section">The rule</h2>
        <p>
          <strong>Never leave a PK without a next step.</strong> When the three cards are
          done, the app asks you for one, with a date.
        </p>
      </section>

      <section className="help-part">
        <h2 className="t-section">How the cards work</h2>
        <ul>
          <li>Tick a step when it is done. Your name and the day stay beside it.</li>
          <li>
            <strong>Auto</strong> means the app ticked it for you: a contact marked Decision
            maker ticks the first step, a contact marked Champion ticks the legend. If it is
            wrong, untick it; the app will not tick it again for the same reason.
          </li>
          <li>
            The two e-mails to the dealer are due 24 hours after the PK. They also show in
            your Tasks: done in one place is done in the other.
          </li>
          <li>&ldquo;Set a date&rdquo; moves a step that has to wait.</li>
          <li>
            A dealer is <strong>Opened</strong> when every step is ticked.
          </li>
        </ul>
      </section>
    </article>
  );
}
