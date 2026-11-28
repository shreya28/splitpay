"""UPI payment links (NPCI 'upi://pay' deep links).

SplitPay never moves money. These links only open the payer's own UPI app (GPay, PhonePe,
Paytm, BHIM...) with the payee, amount and note pre-filled; the payer approves with their PIN.
"""

import re
from urllib.parse import quote, urlencode

# VPA format: handle@psp, e.g. riya.s@okaxis
UPI_ID_RE = re.compile(r"^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$")


def is_valid_upi_id(value: str) -> bool:
    return bool(UPI_ID_RE.fullmatch(value))


def upi_pay_link(payee_upi_id: str, payee_name: str, amount_paise: int, note: str) -> str:
    rupees, paise = divmod(amount_paise, 100)
    params = {
        "pa": payee_upi_id,
        "pn": payee_name[:50],
        "am": f"{rupees}.{paise:02d}",
        "cu": "INR",
        "tn": note[:50],
    }
    return "upi://pay?" + urlencode(params, quote_via=quote)
