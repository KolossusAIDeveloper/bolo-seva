"""Mistakes customers make all the time, met on the live line (12 December 2026).

* A change asked for in the middle of the form: "રકમ બદલવી છે", "મારું નામ
  સુરેશ પટેલ છે" said while another box is asked. It was read as a bad answer
  to the open box. It now changes the named box, and the form goes on from the
  box that was open.
* A mobile number said in pairs, in the spellings a recogniser writes:
  "છયાસી અઠયાસી સિત્યોતેર અઠાણું" for 86 88 77 98.
* The box the customer asked to change is the next question, even when an
  earlier box is empty.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

import pytest

from app.agent.intents import IntentKind, detect_intent
from app.agent.orchestrator import ConversationEngine
from app.agent.strings import loc
from app.db.store import SessionStore
from app.forms.models import FieldType, Language
from app.forms.pack import PACKS_DIR, load_all
from app.language.mobile import collect_digits

REGISTRY = load_all(PACKS_DIR)
NEFT = REGISTRY.get("bob_neft_rtgs_slip")
YES = "હા"
NEFT_ANSWERS = {
    "sender_name": "રમેશ પટેલ", "sender_account_no": "1234567890", "beneficiary_name": "મહેશ પટેલ",
    "beneficiary_bank": "સ્ટેટ બેંક ઓફ ઇન્ડિયા", "beneficiary_branch": "આણંદ",
    "beneficiary_ifsc": "SBIN0005678", "beneficiary_account_no": "99887766554", "amount": "પાંચ હજાર",
}


# --- numbers said in pairs ------------------------------------------------------------


@pytest.mark.parametrize(
    "said",
    [
        "છ્યાસી અઠ્યાસી સિત્તોતેર અઠ્ઠાણું",
        "છયાસી અઠયાસી સિત્યોતેર અઠાણું",  # the joining mark dropped
        "છીયાસી અઠ્ઠ્યાસી સીત્તોતેર અઠ્ઠાણુ",
        "છિયાસી ઇઠયાસી સિતોતેર અઠાણું",
        "છ્યાસી ઈઠ્યાસી સત્યોતેર અઠાણુ",
    ],
)
def test_pairs_in_any_spelling(said: str) -> None:
    assert collect_digits(said) == "86887798"


def test_a_whole_mobile_number_in_pairs() -> None:
    assert collect_digits("નવ્વાણું છયાસી અઠયાસી સિત્યોતેર અઠાણું") == "9986887798"
    assert collect_digits("ચોરાણું સત્યાવીસ બાણું ઓગણ્યાએંસી એક્યાસી") == "9427927981"
    assert collect_digits("નવ્વાણું એંસી સિત્તેર સાઈઠ પચાસ") == "9980706050"


def test_ordinary_words_are_not_numbers() -> None:
    assert collect_digits("મારું નામ રમેશ પટેલ છે, ગામ આણંદ") == ""


# --- how a change is asked for ----------------------------------------------------------


@pytest.mark.parametrize(
    ("said", "box"),
    [
        # The whole name of a box opens it.
        ("તેમની બેંક બદલો", "beneficiary_bank"),  # the payee's bank, not the bank of the form
        ("તેમનો IFSC કોડ ખોટો છે", "beneficiary_ifsc"),
        ("તમારો મોબાઇલ નંબર બદલવો છે", "mobile"),
        # Half a name is still a change: the box it fits is asked about with a yes or no.
        ("રકમ બદલવી છે", None),
        ("IFSC ખોટો છે", None),
        ("મોબાઈલ નંબર બદલવો છે", None),
        ("શાખા ખોટી છે", None),
    ],
)
def test_a_change_names_its_box(said: str, box: str | None) -> None:
    fields = [f for f in NEFT.fieldmap.fields if not f.id.startswith("amount_")]
    intent = detect_intent(said, fields, answering=True)
    assert intent.kind is IntentKind.CORRECTION and intent.field_id == box


def test_the_bank_of_the_form_is_still_changed_by_its_own_words() -> None:
    fields = [f for f in NEFT.fieldmap.fields if not f.id.startswith("amount_")]
    assert detect_intent("બેંક બદલો", fields, answering=True).kind is IntentKind.CHANGE_FORM


# --- the NEFT slip, changed on the spot ------------------------------------------------------


def _neft_at(field_id: str) -> tuple[ConversationEngine, str, Any]:
    engine = ConversationEngine(
        SessionStore(":memory:"), REGISTRY, today=lambda: dt.date(2026, 12, 2), confirm_mode="all_explicit"
    )
    sid = engine.create_session("bob_neft_rtgs_slip", "neft_transfer", Language.GU).session_id
    reply = engine.run_turn(sid, YES, None, "typed")
    for _ in range(40):
        if reply.current_field == field_id and not reply.needs_confirm:
            return engine, sid, reply
        words = YES if reply.needs_confirm or not reply.current_field else NEFT_ANSWERS[reply.current_field]
        reply = engine.run_turn(sid, words, None, "typed")
    raise AssertionError(f"never reached {field_id}")


def test_a_new_name_said_while_the_amount_is_asked() -> None:
    engine, sid, _ = _neft_at("amount")
    held = engine.run_turn(sid, "મારું નામ સુરેશ પટેલ છે", None, "typed")
    assert held.current_field == "sender_name" and held.needs_confirm and "SURESH PATEL" in held.agent_text
    back = engine.run_turn(sid, YES, None, "typed")
    assert engine.get(sid).values["sender_name"] == "SURESH PATEL"
    assert back.current_field == "amount"  # the form goes on where it was


def test_half_a_box_name_with_the_new_value_changes_it_at_once() -> None:
    engine, sid, _ = _neft_at("mobile")
    held = engine.run_turn(sid, "રકમ બદલો દસ હજાર", None, "typed")
    assert held.current_field == "amount" and held.needs_confirm
    back = engine.run_turn(sid, YES, None, "typed")
    assert engine.get(sid).values["amount"] == 10000
    assert back.current_field == "mobile"


def test_half_a_box_name_alone_asks_first() -> None:
    engine, sid, _ = _neft_at("mobile")
    ifsc = engine.run_turn(sid, "IFSC બદલો", None, "typed")
    assert ifsc.needs_confirm and "IFSC" in ifsc.agent_text
    assert engine.run_turn(sid, YES, None, "typed").current_field == "beneficiary_ifsc"
    engine.run_turn(sid, "SBIN0005678", None, "typed")
    assert engine.run_turn(sid, YES, None, "typed").current_field == "mobile"
    asked = engine.run_turn(sid, "રકમ બદલવી છે", None, "typed")
    assert asked.needs_confirm and "રકમ" in asked.agent_text
    opened = engine.run_turn(sid, YES, None, "typed")
    assert opened.current_field == "amount"


def test_words_that_answer_the_open_box_are_its_answer() -> None:
    """A value for another box is looked for only when the words do not fit the open one."""
    engine, sid, _ = _neft_at("beneficiary_name")
    reply = engine.run_turn(sid, "મહેશ પટેલ", None, "typed")
    assert reply.current_field == "beneficiary_name" and reply.needs_confirm
    assert engine.get(sid).values["sender_name"] == "RAMESH PATEL"


def test_the_box_asked_to_change_comes_before_an_earlier_empty_box() -> None:
    """The IFSC code is empty after a new bank; "ખાતા નંબર બદલો" then asks the account number, not the IFSC code."""
    engine, sid, _ = _neft_at("mobile")
    engine.run_turn(sid, "તેમની બેંક બદલો", None, "typed")
    engine.run_turn(sid, "એચડીએફસી બેંક", None, "typed")
    assert engine.run_turn(sid, YES, None, "typed").current_field == "beneficiary_ifsc"
    asked = engine.run_turn(sid, "તેમનો ખાતા નંબર બદલો", None, "typed")
    assert asked.current_field == "beneficiary_account_no"


@pytest.mark.parametrize("said", ["બેંક બદલો", "બેંક ખોટી છે", "change bank", "बैंक बदलो"])
def test_change_bank_after_a_refused_ifsc_opens_the_bank_box_only(said: str) -> None:
    """The IFSC code was refused for the bank; "બેંક બદલો" changes that bank, not the whole form
    (test call, 12 December 2026: every answer was thrown away and the form chosen again)."""
    engine, sid, _ = _neft_at("beneficiary_ifsc")
    engine.run_turn(sid, "HDFC0001234", None, "typed")
    refused = engine.run_turn(sid, YES, None, "typed")
    assert refused.current_field == "beneficiary_ifsc" and "HDFC" in refused.agent_text
    before = dict(engine.get(sid).values)
    opened = engine.run_turn(sid, said, None, "typed")
    s = engine.get(sid)
    assert s.form_id == "bob_neft_rtgs_slip" and opened.current_field == "beneficiary_bank"
    assert {k: v for k, v in before.items() if k != "beneficiary_bank"} == {
        k: v for k, v in s.values.items() if k != "beneficiary_bank"
    }
    engine.run_turn(sid, "એચડીએફસી બેંક", None, "typed")
    assert engine.run_turn(sid, YES, None, "typed").current_field == "beneficiary_ifsc"
    assert s.values["sender_name"] == "RAMESH PATEL"


@pytest.mark.parametrize("said", ["બેંક બદલો", "તેમની બેંક બદલો", "બેંક બદલો એચડીએફસી બેંક"])
def test_a_changed_bank_asks_its_ifsc_code_again(said: str) -> None:
    """The old IFSC code is of the old bank: it goes with it, is asked after the new
    bank, and the form then goes on where it was (12 December 2026)."""
    engine, sid, _ = _neft_at("amount")
    assert engine.get(sid).values["beneficiary_ifsc"] == "SBIN0005678"
    reply = engine.run_turn(sid, said, None, "typed")
    assert "beneficiary_ifsc" not in engine.get(sid).values and "IFSC" in reply.agent_text
    if not reply.needs_confirm:
        engine.run_turn(sid, "એચડીએફસી બેંક", None, "typed")
    asked = engine.run_turn(sid, YES, None, "typed")
    assert asked.current_field == "beneficiary_ifsc"
    engine.run_turn(sid, "HDFC0001234", None, "typed")
    back = engine.run_turn(sid, YES, None, "typed")
    s = engine.get(sid)
    assert s.values["beneficiary_bank"] == "HDFC BANK" and s.values["beneficiary_ifsc"] == "HDFC0001234"
    assert back.current_field == "amount"


def test_changing_another_box_keeps_the_ifsc_code() -> None:
    engine, sid, _ = _neft_at("amount")
    engine.run_turn(sid, "તેમનું નામ બદલો", None, "typed")
    assert engine.get(sid).values["beneficiary_ifsc"] == "SBIN0005678"


def test_change_bank_with_the_new_bank_in_the_same_words() -> None:
    engine, sid, _ = _neft_at("mobile")
    held = engine.run_turn(sid, "બેંક બદલો એચડીએફસી બેંક", None, "typed")
    assert held.current_field == "beneficiary_bank" and held.needs_confirm and "HDFC" in held.agent_text


def test_a_form_without_a_bank_box_changes_its_ifsc_code() -> None:
    engine = ConversationEngine(
        SessionStore(":memory:"), REGISTRY, today=lambda: dt.date(2026, 12, 2), confirm_mode="all_explicit"
    )
    pack = REGISTRY.get("bob_pmjjby_consent")
    sid = engine.create_session("bob_pmjjby_consent", "pmjjby_enrol", Language.GU).session_id
    s = engine.get(sid)
    assert engine._bank_box(s, pack, engine._plan(s, pack)) == "ifsc"


def test_change_form_asks_before_it_erases_and_no_keeps_the_form() -> None:
    engine, sid, _ = _neft_at("mobile")
    asked = engine.run_turn(sid, "ફોર્મ બદલો", None, "typed")
    assert asked.needs_confirm and engine.get(sid).form_id == "bob_neft_rtgs_slip"
    kept = engine.run_turn(sid, "ના", None, "typed")
    assert kept.current_field == "mobile" and engine.get(sid).values["sender_name"] == "RAMESH PATEL"
    engine.run_turn(sid, "બીજું ફોર્મ", None, "typed")
    engine.run_turn(sid, YES, None, "typed")
    assert engine.get(sid).form_id is None and not engine.get(sid).values


def test_every_amount_box_follows_a_changed_amount() -> None:
    from app.forms import filler

    engine, sid, _ = _neft_at("mobile")
    engine.run_turn(sid, "રકમ બદલો બાર લાખ ચોત્રીસ હજાર પાંચસો સડસઠ", None, "typed")
    engine.run_turn(sid, YES, None, "typed")
    s = engine.get(sid)
    values = filler.apply_derived(NEFT, engine._plan_values(s, engine._plan(s, NEFT)))
    words = "RUPEES TWELVE LAKH THIRTY FOUR THOUSAND FIVE HUNDRED SIXTY SEVEN ONLY"
    assert values["amount"] == values["amount_bank_copy"] == 1234567
    assert values["amount_in_words"] == values["amount_in_words_bank_copy"] == words


# --- every form -------------------------------------------------------------------------------

_SAMPLE = {
    FieldType.NAME: "રમેશ પટેલ", FieldType.MOBILE_IN: "9876543210", FieldType.DATE: "01/01/1990",
    FieldType.PINCODE: "388001", FieldType.IFSC: "BARB0ANANDX", FieldType.INR_AMOUNT: "પાંચ હજાર",
    FieldType.AADHAAR: "નથી", FieldType.PAN: "ABCDE1234F",
}


def _sample(field: Any) -> str:
    return _SAMPLE.get(field.type, "12345678901" if "account" in field.id else "આણંદ")


@pytest.mark.parametrize(
    ("form_id", "service_id"),
    [(pid, sid) for pid, pack in REGISTRY.packs.items() for sid in pack.services],
)
def test_a_box_named_with_a_change_word_is_opened_on_every_form(form_id: str, service_id: str) -> None:
    pack = REGISTRY.get(form_id)
    engine = ConversationEngine(
        SessionStore(":memory:"), REGISTRY, today=lambda: dt.date(2026, 12, 2), confirm_mode="all_explicit"
    )
    sid = engine.create_session(form_id, service_id, Language.GU).session_id
    reply = engine.run_turn(sid, YES, None, "typed")
    answered: list[str] = []
    area = iter(["ગામ"])
    for _ in range(80):
        field_id = reply.current_field
        state = str(getattr(reply.state, "value", reply.state))
        if state.startswith("EXPLAIN") and not reply.needs_confirm:
            reply = engine.run_turn(sid, next(area, YES), None, "typed")
            continue
        if reply.needs_confirm or not field_id:
            reply = engine.run_turn(sid, YES, None, "typed")
            continue
        field = pack.fieldmap.get(field_id)
        if field.type is FieldType.ENUM and field.options:
            reply = engine.run_turn(sid, loc(next(iter(field.options.values())), Language.GU) or YES, None, "typed")
            continue
        if field.type in (FieldType.BOOL, FieldType.ENUM) or field.type is None:
            reply = engine.run_turn(sid, YES, None, "typed")
            continue
        if len(answered) >= 3:
            break
        reply = engine.run_turn(sid, _sample(field), None, "typed")
        if reply.needs_confirm:
            answered.append(field_id)
    if len(answered) < 3 or not reply.current_field:
        pytest.skip("fewer than three boxes to answer before the end")
    target = answered[0]
    label = loc(pack.fieldmap.get(target).label, Language.GU)
    opened = engine.run_turn(sid, f"{label} બદલો", None, "typed")
    assert opened.current_field == target, opened.agent_text
