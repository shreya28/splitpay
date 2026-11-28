import random

import pytest

from app.money import SplitError, compute_balances, compute_shares, format_inr, settle_up
from app.upi import is_valid_upi_id, upi_pay_link


class TestComputeShares:
    def test_equal_split_distributes_every_paisa(self):
        # ₹100 / 3 = 33.34 + 33.33 + 33.33
        assert compute_shares(10_000, "equal", [1, 2, 3]) == {1: 3334, 2: 3333, 3: 3333}

    def test_exact_must_sum_to_total(self):
        assert compute_shares(1000, "exact", [1, 2], {1: 600, 2: 400}) == {1: 600, 2: 400}
        with pytest.raises(SplitError, match="add up"):
            compute_shares(1000, "exact", [1, 2], {1: 600, 2: 300})

    def test_percent_uses_basis_points(self):
        assert compute_shares(10_000, "percent", [1, 2], {1: 7000, 2: 3000}) == {1: 7000, 2: 3000}
        with pytest.raises(SplitError, match="100%"):
            compute_shares(10_000, "percent", [1, 2], {1: 5000, 2: 4000})

    def test_shares_weights(self):
        # 2 nights vs 1 night of a ₹3,000 room
        assert compute_shares(300_000, "shares", [1, 2], {1: 2, 2: 1}) == {1: 200_000, 2: 100_000}

    @pytest.mark.parametrize(
        "args, msg",
        [
            ((0, "equal", [1]), "greater than zero"),
            ((100, "equal", []), "at least one"),
            ((100, "equal", [1, 1]), "only once"),
            ((100, "bogus", [1]), "Unknown split"),
            ((100, "shares", [1, 2], {1: 1}), "every person"),
            ((100, "shares", [1], {1: 1, 2: 1}), "not in the split"),
            ((100, "shares", [1, 2], {1: 1, 2: 0}), "greater than zero"),
        ],
    )
    def test_invalid_input(self, args, msg):
        with pytest.raises(SplitError, match=msg):
            compute_shares(*args)

    def test_shares_always_sum_to_amount_fuzz(self):
        rng = random.Random(42)
        for _ in range(500):
            n = rng.randint(1, 12)
            people = list(range(1, n + 1))
            amount = rng.randint(1, 10_000_000)
            kind = rng.choice(["equal", "shares"])
            values = {p: rng.randint(1, 9) for p in people} if kind == "shares" else None
            shares = compute_shares(amount, kind, people, values)
            assert sum(shares.values()) == amount
            assert all(s >= 0 for s in shares.values())


class TestSettleUp:
    def test_goa_trip_example(self):
        riya, arjun, meena, karthik = 1, 2, 3, 4
        everyone = [riya, arjun, meena, karthik]
        expenses = [
            (riya, 800_000, compute_shares(800_000, "equal", everyone)),  # hotel ₹8,000
            (arjun, 240_000, compute_shares(240_000, "equal", everyone)),  # dinner ₹2,400
            (meena, 120_000, compute_shares(120_000, "equal", [meena, karthik])),  # cab ₹1,200
        ]
        balances = compute_balances(expenses, [])
        assert balances == {riya: 540_000, arjun: -20_000, meena: -200_000, karthik: -320_000}

        payments = settle_up(balances)
        assert [(p.from_user_id, p.to_user_id, p.amount_paise) for p in payments] == [
            (karthik, riya, 320_000),
            (meena, riya, 200_000),
            (arjun, riya, 20_000),
        ]

    def test_settlements_reduce_balances(self):
        balances = compute_balances([(1, 1000, {1: 500, 2: 500})], [(2, 1, 500)])
        assert balances == {1: 0, 2: 0}
        assert settle_up(balances) == []

    def test_members_with_no_activity_show_zero(self):
        assert compute_balances([], [], members=[7, 8]) == {7: 0, 8: 0}

    def test_rejects_unbalanced_input(self):
        with pytest.raises(ValueError):
            settle_up({1: 100, 2: -50})

    def test_payments_clear_everything_within_n_minus_1_fuzz(self):
        rng = random.Random(7)
        for _ in range(300):
            n = rng.randint(2, 15)
            people = list(range(1, n + 1))
            expenses = []
            for _ in range(rng.randint(1, 20)):
                payer = rng.choice(people)
                parts = rng.sample(people, rng.randint(1, n))
                amount = rng.randint(1, 5_000_000)
                expenses.append((payer, amount, compute_shares(amount, "equal", parts)))
            balances = compute_balances(expenses, [])
            payments = settle_up(balances)

            nonzero = sum(1 for b in balances.values() if b)
            assert len(payments) <= max(nonzero - 1, 0)
            after = compute_balances([], [(p.from_user_id, p.to_user_id, p.amount_paise) for p in payments])
            for u, b in balances.items():
                assert b + after.get(u, 0) == 0
            assert all(p.amount_paise > 0 for p in payments)


@pytest.mark.parametrize(
    "paise, text",
    [(0, "₹0.00"), (5, "₹0.05"), (99_999, "₹999.99"), (123_456_78, "₹1,23,456.78"),
     (10_000_000_00, "₹1,00,00,000.00"), (-250_00, "-₹250.00")],
)
def test_format_inr(paise, text):
    assert format_inr(paise) == text


def test_upi_link_and_validation():
    assert is_valid_upi_id("riya.s@okaxis")
    assert not is_valid_upi_id("not-a-upi")
    assert not is_valid_upi_id("a@b c")
    link = upi_pay_link("riya.s@okaxis", "Riya S", 320_000, "Goa Trip - SplitPay")
    assert link == "upi://pay?pa=riya.s%40okaxis&pn=Riya%20S&am=3200.00&cu=INR&tn=Goa%20Trip%20-%20SplitPay"
