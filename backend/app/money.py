"""Pure money logic: splitting expenses, computing balances, and minimising settle-up payments.

Everything works in integer paise. No floats anywhere, so balances always sum to exactly zero.
"""

import heapq
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass

SPLIT_TYPES = ("equal", "exact", "percent", "shares")


class SplitError(ValueError):
    pass


def _distribute(amount: int, weights: list[int]) -> list[int]:
    """Split `amount` proportionally to `weights`, using the largest-remainder method.

    Every paisa is allocated: the result always sums to exactly `amount`.
    Ties on remainders go to the earlier position, so results are deterministic.
    """
    total = sum(weights)
    raw = [amount * w for w in weights]
    shares = [r // total for r in raw]
    leftover = amount - sum(shares)
    order = sorted(range(len(weights)), key=lambda i: (-(raw[i] % total), i))
    for i in order[:leftover]:
        shares[i] += 1
    return shares


def compute_shares(
    amount_paise: int,
    split_type: str,
    participants: list[int],
    values: dict[int, int] | None = None,
) -> dict[int, int]:
    """Return {user_id: share_paise} for one expense.

    values meaning by split_type:
      equal   -> ignored
      exact   -> paise owed by each participant; must sum to amount_paise
      percent -> basis points (1% = 100); must sum to 10000
      shares  -> positive integer weights (e.g. 2 nights vs 1 night)
    """
    if amount_paise <= 0:
        raise SplitError("Amount must be greater than zero.")
    if not participants:
        raise SplitError("Pick at least one person to split with.")
    if len(set(participants)) != len(participants):
        raise SplitError("Each person can appear only once in a split.")
    if split_type not in SPLIT_TYPES:
        raise SplitError(f"Unknown split type '{split_type}'.")

    if split_type == "equal":
        return dict(zip(participants, _distribute(amount_paise, [1] * len(participants))))

    values = values or {}
    missing = [p for p in participants if p not in values]
    if missing:
        raise SplitError("Enter a value for every person in the split.")
    if set(values) - set(participants):
        raise SplitError("Values were given for people who are not in the split.")
    weights = [values[p] for p in participants]
    if any(w <= 0 for w in weights):
        raise SplitError("Every value must be greater than zero.")

    if split_type == "exact":
        if sum(weights) != amount_paise:
            raise SplitError("Exact amounts must add up to the total.")
        return dict(zip(participants, weights))

    if split_type == "percent" and sum(weights) != 10_000:
        raise SplitError("Percentages must add up to 100%.")

    return dict(zip(participants, _distribute(amount_paise, weights)))


@dataclass(frozen=True)
class Payment:
    from_user_id: int
    to_user_id: int
    amount_paise: int


def compute_balances(
    expenses: Iterable[tuple[int, int, dict[int, int]]],
    settlements: Iterable[tuple[int, int, int]],
    members: Iterable[int] = (),
) -> dict[int, int]:
    """Net balance per user. Positive = others owe them; negative = they owe.

    expenses:    (paid_by, amount_paise, {user_id: share_paise})
    settlements: (from_user_id, to_user_id, amount_paise)
    """
    bal: dict[int, int] = defaultdict(int)
    for m in members:
        bal[m] += 0
    for paid_by, amount, shares in expenses:
        bal[paid_by] += amount
        for user_id, share in shares.items():
            bal[user_id] -= share
    for frm, to, amount in settlements:
        bal[frm] += amount
        bal[to] -= amount
    return dict(bal)


def settle_up(balances: dict[int, int]) -> list[Payment]:
    """Suggest repayments that clear every balance.

    Greedy: repeatedly match the biggest debtor with the biggest creditor. Each step clears at
    least one person, so it needs at most (people with a non-zero balance - 1) payments.
    (Finding the true minimum is NP-hard; greedy is optimal or near-optimal in practice.)
    """
    if sum(balances.values()) != 0:
        raise ValueError("Balances must sum to zero.")
    creditors = [(-b, u) for u, b in balances.items() if b > 0]
    debtors = [(b, u) for u, b in balances.items() if b < 0]
    heapq.heapify(creditors)
    heapq.heapify(debtors)

    payments: list[Payment] = []
    while creditors and debtors:
        c_neg, creditor = heapq.heappop(creditors)
        d_neg, debtor = heapq.heappop(debtors)
        owed_to, owes = -c_neg, -d_neg
        pay = min(owed_to, owes)
        payments.append(Payment(debtor, creditor, pay))
        if owed_to > pay:
            heapq.heappush(creditors, (-(owed_to - pay), creditor))
        if owes > pay:
            heapq.heappush(debtors, (-(owes - pay), debtor))
    return payments


def format_inr(paise: int) -> str:
    """Format paise as Indian rupees with lakh/crore grouping, e.g. 12345678 -> '₹1,23,456.78'."""
    sign = "-" if paise < 0 else ""
    rupees, p = divmod(abs(paise), 100)
    s = str(rupees)
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups) + "," + tail
    return f"{sign}₹{s}.{p:02d}"
