import json
import unittest
from pathlib import Path

from finance_demo import replay

EVENTS = json.loads((Path(__file__).resolve().parents[1] / 'examples/events.json').read_text())


def base(payment='agency-1'):
    return next(x.copy() for x in EVENTS if x['payment_id'] == payment and x['kind'] == 'intake')


def event(i, kind, actor, payment_id='agency-1', **fields):
    return dict(event_id=f'test-{i}', kind=kind, actor=actor, payment_id=payment_id, **fields)


class FinanceDemoTests(unittest.TestCase):
    def test_full_fixture(self):
        r = replay(EVENTS)
        self.assertEqual({k: v['state'] for k, v in r['board'].items()}, {
            'vendor-1': 'reconciled', 'agency-1': 'needs_reconciliation',
            'creator-1': 'reconciled', 'creator-2': 'needs_post_check',
            'card-1': 'reconciled', 'payroll-1': 'external_handoff',
        })
        self.assertEqual(len(r['daily_digest']['open_items']), 3)
        self.assertEqual(sum(e['result'] == 'duplicate ignored' for e in r['events']), 1)
        self.assertNotIn('rejected', {e['result'] for e in r['events']})

    def test_one_approver_cannot_count_twice(self):
        r = replay([base(), event(1, 'approve', 'demo-approver-a'),
                    event(2, 'approve', 'demo-approver-a'),
                    event(3, 'simulate_transfer', 'demo-execution')])
        self.assertEqual(r['board']['agency-1']['state'], 'awaiting_approval')
        self.assertEqual([e['result'] for e in r['events'][-2:]], ['rejected', 'rejected'])

    def test_review_actor_cannot_execute(self):
        r = replay([base(), event(1, 'approve', 'demo-approver-a'), event(2, 'approve', 'demo-approver-b'),
                    event(3, 'simulate_transfer', 'demo-ap')])
        self.assertEqual(r['events'][-1]['result'], 'rejected')
        self.assertEqual(r['board']['agency-1']['state'], 'ready')

    def test_invoice_duplicate(self):
        first = base()
        second = dict(first, event_id='test-new', payment_id='new-id')
        r = replay([first, second])
        self.assertEqual(r['events'][-1]['reason'], 'duplicate invoice')
        self.assertEqual(len(r['board']), 1)

    def test_event_id_conflict(self):
        first = base()
        r = replay([first, dict(first, amount_minor=123)])
        self.assertEqual(r['events'][-1]['reason'], 'event ID conflict')

    def test_creator_cannot_release_before_post(self):
        item = base('creator-2')
        r = replay([item, event(1, 'simulate_transfer', 'demo-execution', 'creator-2')])
        self.assertEqual(r['events'][-1]['result'], 'rejected')
        self.assertEqual(r['board']['creator-2']['state'], 'needs_post_check')

    def test_match_receipt_uses_currency_as_well_as_amount(self):
        item = base('creator-1')
        r = replay([item, event(1, 'simulate_transfer', 'demo-execution', 'creator-1'),
                    event(2, 'record_receipt', 'demo-receipt-feed', 'creator-1',
                          amount_minor=item['amount_minor'], currency='SGD')])
        self.assertEqual(r['board']['creator-1']['state'], 'needs_reconciliation')

    def test_rejects_receipt_before_transfer(self):
        item = base('creator-1')
        r = replay([item, event(1, 'record_receipt', 'demo-receipt-feed', 'creator-1',
                                amount_minor=item['amount_minor'], currency='USD')])
        self.assertEqual(r['events'][-1]['result'], 'rejected')
        self.assertEqual(r['board']['creator-1']['state'], 'ready')

    def test_rejects_untyped_money(self):
        for value in (True, '4200', 42.0, 0, -1):
            with self.subTest(value=value):
                r = replay([dict(base(), amount_minor=value)])
                self.assertEqual(r['events'][-1]['reason'], 'invalid amount or currency')

    def test_threshold_is_inclusive_for_two_approvers(self):
        r = replay([dict(base('creator-1'), amount_minor=100000)])
        self.assertEqual(r['board']['creator-1']['approvals_required'], 2)

    def test_card_and_payroll_do_not_use_transfer_path(self):
        for payment in ('card-1', 'payroll-1'):
            with self.subTest(payment=payment):
                r = replay([base(payment), event(1, 'approve', 'demo-approver-a', payment),
                            *([event(2, 'approve', 'demo-approver-b', payment)] if payment == 'payroll-1' else []),
                            event(3, 'simulate_transfer', 'demo-execution', payment)])
                self.assertEqual(r['events'][-1]['reason'], 'transfer not allowed')
                self.assertEqual(r['board'][payment]['state'], 'ready')
