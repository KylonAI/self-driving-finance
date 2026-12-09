"""Local replay of synthetic accounts-payable events. Standard library only."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
REVIEWERS = frozenset({'demo-approver-a', 'demo-approver-b'})
APPROVAL_LIMIT_USD_MINOR = 100_000  # Example only; not a production rule.
TOKEN = re.compile(r'[a-z0-9][a-z0-9-]{0,63}\Z')
RECEIPT_CURRENCIES = frozenset({'USD', 'SGD', 'GBP'})


def require(condition, message):
    if not condition:
        raise ValueError(message)


def valid_token(value):
    return type(value) is str and TOKEN.fullmatch(value) is not None


def money_ok(amount, currency):
    return type(amount) is int and amount > 0 and type(currency) is str and currency in RECEIPT_CURRENCIES


def replay(events):
    board = {}
    invoice_keys = set()
    seen_events = {}
    results = []
    for event in events:
        event_id = event.get('event_id') if isinstance(event, dict) else None
        try:
            require(isinstance(event, dict) and valid_token(event_id), 'invalid event ID')
            if event_id in seen_events:
                canonical = json.dumps(event, sort_keys=True, separators=(',', ':'))
                require(canonical == seen_events[event_id], 'event ID conflict')
                results.append({'event_id': event_id, 'result': 'duplicate ignored'})
                continue
            payment_id, actor, kind = (event.get(k) for k in ('payment_id', 'actor', 'kind'))
            require(valid_token(payment_id) and valid_token(actor), 'invalid payment ID or actor')
            row = board.get(payment_id)
            if kind == 'intake':
                require(actor == 'demo-ap' and row is None, 'invalid or duplicate intake')
                entity, payee, invoice = (event.get(k) for k in ('entity', 'payee', 'invoice'))
                require(all(valid_token(x) for x in (entity, payee, invoice)), 'invalid invoice key')
                key = (entity, payee, invoice)
                require(key not in invoice_keys, 'duplicate invoice')
                category, rail = event.get('category'), event.get('rail')
                require(category in ('vendor', 'agency', 'creator', 'company_card', 'payroll'), 'unsupported category')
                require(rail == {'company_card': 'card', 'payroll': 'external'}.get(category, 'transfer'), 'unsupported rail')
                amount, currency = event.get('amount_minor'), event.get('currency')
                require(money_ok(amount, currency), 'invalid amount or currency')
                confirmed, post_verified = event.get('price_agreed') is True, event.get('post_verified') is True
                need = 2 if category == 'payroll' or currency != 'USD' or amount >= APPROVAL_LIMIT_USD_MINOR else 1
                fast = category == 'creator' and need == 1 and confirmed and post_verified
                board[payment_id] = {
                    'category': category, 'rail': rail, 'entity': entity, 'payee': payee,
                    'invoice': invoice, 'amount_minor': amount, 'currency': currency,
                    'approvals': [], 'approvals_required': 0 if fast else need,
                    'state': 'ready' if fast else 'needs_post_check' if category == 'creator' and not post_verified else 'awaiting_approval',
                }
                invoice_keys.add(key)
            else:
                require(row is not None, 'unknown payment')
                state = row['state']
                if kind == 'verify_post':
                    require(actor == 'demo-ap' and state == 'needs_post_check', 'post check not allowed')
                    # A late post check still needs manual approval in this demo.
                    row['state'] = 'awaiting_approval'
                elif kind == 'approve':
                    require(actor in REVIEWERS and state == 'awaiting_approval', 'approval not allowed')
                    require(actor not in row['approvals'], 'approver already counted')
                    row['approvals'].append(actor)
                    if len(row['approvals']) == row['approvals_required']:
                        row['state'] = 'ready'
                elif kind == 'simulate_transfer':
                    require(actor == 'demo-execution' and state == 'ready' and row['rail'] == 'transfer', 'transfer not allowed')
                    row['state'] = 'awaiting_receipt'
                elif kind == 'send_to_payroll_provider':
                    require(actor == 'demo-payroll-owner' and state == 'ready' and row['rail'] == 'external', 'payroll handoff not allowed')
                    row['state'] = 'external_handoff'
                elif kind == 'record_receipt':
                    rail = row['rail']
                    allowed = (rail == 'transfer' and actor == 'demo-receipt-feed' and state == 'awaiting_receipt') or (rail == 'card' and actor == 'demo-cardholder' and state == 'ready')
                    require(allowed, 'receipt not allowed')
                    amount, currency = event.get('amount_minor'), event.get('currency')
                    require(money_ok(amount, currency), 'invalid receipt amount or currency')
                    row['receipt'] = {'amount_minor': amount, 'currency': currency}
                    row['state'] = 'reconciled' if (amount, currency) == (row['amount_minor'], row['currency']) else 'needs_reconciliation'
                else:
                    raise ValueError('unsupported event type')
            seen_events[event_id] = json.dumps(event, sort_keys=True, separators=(',', ':'))
            results.append({'event_id': event_id, 'result': 'accepted'})
        except ValueError as error:
            results.append({'event_id': event_id, 'result': 'rejected', 'reason': str(error)})
    return {
        'mode': 'local simulation', 'board': board, 'events': results,
        'daily_digest': {
            'open_items': [{'payment_id': key, 'state': row['state']} for key, row in board.items()
                           if row['state'] != 'reconciled'],
            'by_state': dict(Counter(row['state'] for row in board.values())),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('events', nargs='?', type=Path, default=ROOT / 'examples/events.json')
    args = parser.parse_args()
    events = json.loads(args.events.read_text(encoding='utf-8'))
    require(isinstance(events, list), 'expected a JSON list of synthetic events')
    print(json.dumps(replay(events), indent=2))


if __name__ == '__main__':
    main()
