"""The guards: cross-checks, the OTP guard, the Aadhaar numbers to hide.

These protect the customer and are not part of the questions. They are apart
from the answer handling so that a change to how a box is read cannot weaken
them by accident: an OTP is refused before it is kept anywhere, a full Aadhaar
number never leaves in a reply, and an answer that cannot agree with the
others is asked again now and not found at the download.
"""

from __future__ import annotations

from app.agent.handlers.common import _Turn
from app.agent.intents import looks_like_otp
from app.agent.strings import has, loc, t
from app.db.models import SessionState
from app.forms import crosscheck
from app.forms.models import FieldDef, FieldType, FormUpdate, InputSource
from app.forms.pack import FormPack


class SafetyMixin:
    """The guards. Needs ``self._plan``, ``self._audit`` and ``self.today``."""

    IFSC_TRIES = 3  # an IFSC code of another bank, this many times: the box is left blank

    @staticmethod
    def _aadhaar_numbers(s: SessionState, pack: FormPack | None) -> list[str]:
        """Every Aadhaar number this session holds, confirmed or still waiting for a yes."""
        if pack is None:
            return []
        ids = {f.id for f in pack.fieldmap.fields if f.type is FieldType.AADHAAR}
        found = [str(v) for k, v in s.values.items() if k in ids and v]
        if s.pending is not None and s.pending.field_id in ids and s.pending.value:
            found.append(str(s.pending.value))
        return found

    @staticmethod
    def _otp_like_answer(text: str, current: FieldDef | None) -> bool:
        """True when six bare digits arrive where six digits cannot be the answer.

        A PIN code, an amount, a date typed as digits and a free-text box can
        all be six digits. Anywhere else (a name, a mobile number, a yes-or-no
        question, the bank choice) six digits is most likely an OTP the
        customer was told to read out. It is refused, never stored.
        """
        if not looks_like_otp(text):
            return False
        six_digits_fit = {FieldType.PINCODE, FieldType.INR_AMOUNT, FieldType.DATE, FieldType.TEXT}
        return current is None or current.type not in six_digits_fit

    @staticmethod
    def _ifsc_words(s: SessionState, pack: FormPack, finding: crosscheck.CrossFinding, field_id: str, known: dict) -> str:
        """What is said when an IFSC code and a bank do not agree: whose code it is, and what to do."""
        ifsc_id = finding.field_ids[0]
        code = str(known.get(ifsc_id) or "")
        code_bank = crosscheck.ifsc_bank_name(code) or {"gu": "બીજી બેંક", "hi": "दूसरे बैंक", "mr": "दुसऱ्या बँके"}.get(
            str(s.language.value if hasattr(s.language, "value") else s.language)[:2], "another bank"
        )
        if finding.code == "ifsc_other_bank":
            form_bank = crosscheck.ifsc_bank_name(pack.source.bank.code + "0") or pack.source.bank.name
            return t("cross_ifsc_other_bank", s.language, code_bank=code_bank, form_bank=form_bank)
        bank = pack.fieldmap.get(finding.field_ids[1])
        said = str(known.get(bank.id) or "") if bank is not None else ""
        if field_id != ifsc_id:  # the bank was said last: that is the box asked again
            return t("cross_ifsc_bank_mismatch_bank", s.language, code=code, code_bank=code_bank, said=said)
        label = loc(bank.label, s.language) if bank is not None else ""
        return t("cross_ifsc_bank_mismatch", s.language, code_bank=code_bank, said=said, bank_label=label)

    def _cross_say(self, s: SessionState, pack: FormPack, field_id: str, src: InputSource, turn: _Turn) -> None:
        """Right after a box is written: does it agree with the other answers?

        A warning is said once and the conversation goes on; the customer may
        be right. A blocker cannot be right, so the box is emptied and asked
        again now, while the customer is here, and not found at the download.
        """
        p = self._plan(s, pack)
        if p is None:
            return
        known = {**p.forced, **s.values}
        found = crosscheck.about(crosscheck.run(pack, known, service_id=p.service_id, today=self.today()), field_id)
        if not found:
            return
        finding = next((f for f in found if f.severity == "blocker"), found[0])
        key = f"cross_{finding.code}"
        if finding.code.startswith("ifsc_") and finding.severity == "blocker":
            # Asked three times and still two banks: the code is left blank, never printed
            # wrong, and the conversation goes on. The bank fills it in by hand.
            tries = s.retries.get("ifsc_bank", 0) + 1
            s.retries["ifsc_bank"] = tries
            if tries >= self.IFSC_TRIES:
                ifsc_id = finding.field_ids[0]
                s.values.pop(ifsc_id, None)
                s.originals.pop(ifsc_id, None)
                s.read_ok = [i for i in s.read_ok if i != ifsc_id]
                if ifsc_id not in s.blank_by_choice:
                    s.blank_by_choice.append(ifsc_id)
                if s.ask_first == ifsc_id:
                    s.ask_first = None
                turn.updates.append(FormUpdate(field_id=ifsc_id, value=None, source=src))
                turn.say(t("cross_ifsc_left_blank", s.language))
                self._audit(s, "cross_check", detail={"code": finding.code, "field_id": ifsc_id, "left_blank": "yes"})
                return
        if finding.code.startswith("ifsc_"):
            turn.say(self._ifsc_words(s, pack, finding, field_id, known))
        elif has(key):
            turn.say(t(key, s.language))
        self._audit(s, "cross_check", detail={"code": finding.code, "field_id": field_id})
        if finding.severity != "blocker":
            return
        s.values.pop(field_id, None)
        s.originals.pop(field_id, None)
        s.read_ok = [i for i in s.read_ok if i != field_id]
        if s.last_implicit == field_id:
            s.last_implicit = None
        turn.updates.append(FormUpdate(field_id=field_id, value=None, source=src))
