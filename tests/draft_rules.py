"""Run from the project root with python -B tests/draft_rules.py."""
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'relay'))
from draft import Auction, DraftRoom, InvalidDraft, settings


def config(budget=100, cap=11):
    return dict(op='setup', budget=budget, cap=cap, rosterHash='a'*64, ids=list(range(1, 2*cap + 1)))


def act(a, op, amount=None):
    msg = dict(op=op, rev=a.revision)
    if amount is not None:
        msg['amount'] = amount
    a.act(a.turn, msg)


def begin(budget=100, cap=11):
    a = Auction(settings(config(budget, cap)))
    act(a, 'heads')
    act(a, 'first' if not a.turn else 'second')
    return a


class DraftTests(unittest.TestCase):
    def test_settings(self):
        for override in [dict(cap=10),dict(cap=16),dict(cap=12),dict(budget=150),
                         dict(budget=100.0),dict(ids=list(range(1,22))),
                         dict(ids=[1]*22),dict(ids=[True]+list(range(2,23)))]:
            with self.assertRaises(InvalidDraft):
                settings({**config(),**override})
        room = DraftRoom()
        room.receive(0,config())
        for slot,msg in [(0,config()),(1,config()),(1,dict(config(200),op='join')),
                         (1,dict(config(),op='join',rosterHash='b'*64))]:
            with self.assertRaises(InvalidDraft):
                room.receive(slot,msg)

    def test_coin_turn_and_tampering(self):
        for face in ('heads','tails'):
            for guess in ('heads','tails'):
                for order in ('first','second'):
                    a = Auction(settings(config()))
                    with patch('draft.secrets.choice',return_value=face):
                        act(a,guess)
                    self.assertEqual(a.turn,int(guess==face))
                    act(a,order)
                    self.assertEqual(a.turn,int((guess==face)==(order=='first')))
        a = begin()
        before = a.view()
        for slot, change in [(1,{}),(0,dict(rev=0)),(0,dict(op='pass')),(0,dict(op='buy')),
                             (0,dict(money=200)),(0,dict(player=a.current))]+[
                                 (0,dict(amount=v)) for v in (-1,0.2,True,101,None,'1')]:
            with self.assertRaises(InvalidDraft):
                a.act(slot,dict({'op':'bid','rev':a.revision,'amount':0},**change))
            self.assertEqual(before,a.view())
        with self.assertRaises(InvalidDraft):
            act(a,'pass')
        act(a,'bid',0)
        with self.assertRaises(InvalidDraft):
            act(a,'raise',0)
        act(a,'raise',99)
        act(a,'raise',100)
        act(a,'pass')
        self.assertEqual((a.money,a.turn,a.phase),([0,100],1,'allocate'))
        act(a,'gift')
        act(a,'take')
        self.assertEqual(list(map(len,a.teams)),[2,1])
        while a.phase=='allocate':
            act(a,'take')
        self.assertEqual([len(t) for t in a.teams],[11,11])
        self.assertEqual(a.money,[0,100])

    def test_give_and_counter(self):
        a = begin()
        n = a.current
        act(a,'give',0)
        for op in ['pass','bid','raise','buy']:
            with self.assertRaises(InvalidDraft):
                act(a,op)
        act(a,'return',7)
        act(a,'return',9)
        act(a,'accept')
        self.assertEqual((a.turn,a.money,a.teams),(1,[91,100],[[],[n]]))
        act(a,'bid',0)
        act(a,'give',20)
        act(a,'return',91)  # Blue cannot raise, so accepts automatically
        self.assertEqual((a.turn,a.money,a.history[-1][1:]),(0,[91,9],[0,'give',91]))
        act(a,'give',9)
        self.assertEqual((a.turn,a.money),(1,[82,9]))

    def test_both_broke_and_pool_exhaustion(self):
        a = begin(100,15)
        a.money = [0,0]
        act(a,'bid',0)
        act(a,'pass')
        self.assertEqual([r[1] for r in a.history],[0,1]*11)
        self.assertEqual(a.phase,'done')
        self.assertEqual(len(a.pool),8)
        self.assertEqual(a.stopped,[True,True])
        a = begin()
        a.pool=[a.current]
        act(a,'bid',0)
        act(a,'pass')
        self.assertEqual(a.phase,'short')

    def test_slots(self):
        for budget in [100,200]:
            a=begin(budget,15)
            while a.phase!='done':
                if a.phase=='bonus':
                    self.assertGreaterEqual(len(a.teams[a.turn]),11)
                    act(a,'buy')
                elif a.phase=='open':
                    act(a,'bid',0)
                else:
                    act(a,'pass')
            self.assertEqual([len(t) for t in a.teams],[15,15])
            self.assertEqual(a.money,[budget-4*budget//20]*2)
            self.assertEqual(a.pool,[])
        a=begin(100,12)
        act(a,'bid',95)
        act(a,'pass')
        while a.phase!='bonus':
            act(a,'bid',0)
            act(a,'pass')
        act(a,'buy')
        self.assertEqual(a.money,[0,100])
        act(a,'gift')
        self.assertEqual(len(a.teams[0]),12)
        act(a,'stop')
        self.assertEqual(a.phase,'done')

    def test_team_validation(self):
        room=DraftRoom()
        room.receive(1,dict(config(),op='join'))
        room.receive(0,config())
        a=room.auction
        act(a,'heads')
        act(a,'first')
        while a.phase!='done':
            act(a,'bid',0)
            act(a,'pass')
        blue,red=[dict(numbers=team,shape='4-3-3',plan='balanced') for team in a.teams]
        meta=dict(level=1,minutes=3,revision=0)
        for ids in (blue['numbers'],red['numbers'][:-1],red['numbers'][:10]+[None],[a.teams[1][0]]*11):
            with self.assertRaises(InvalidDraft):
                room.receive(1,dict(meta,op='ready',pick=dict(red,numbers=ids)))
        room.receive(1,dict(meta,op='ready',pick=red))
        for b,r in [(red,red),(blue,dict(red,numbers=list(reversed(a.teams[1]))))]:
            with self.assertRaises(InvalidDraft):
                room.receive(0,dict(meta,op='start',blue=b,red=r))
        room.receive(0,dict(meta,op='start',blue=blue,red=red))
        self.assertTrue(room.started)

    def test_random_drafts(self):
        rng=random.Random(33)
        for budget in [100,200]:
            for cap in range(11,16):
                for _ in range(100):
                    a=begin(budget,cap)
                    for _ in range(500):
                        if a.phase=='done':
                            break
                        ops={'open':['bid','give'],'keep':['pass','raise','give'],
                             'give':['accept','return'],'bonus':['buy','stop'],'allocate':['take','gift']}
                        op=rng.choice(ops[a.phase])
                        price=None
                        if op in ('give','bid','raise','return'):
                            low=0 if a.bid is None else a.bid+1
                            if low>a.money[a.turn]:
                                op='pass'
                            else:
                                price=rng.randint(low,a.money[a.turn])
                        act(a,op,price)
                        for i in (0,1):
                            total=sum(p for _,s,k,p in a.history if (s^(k=='give'))==i)
                            self.assertEqual(a.money[i]+total+(a.limit[i]-11)*a.cost,budget)
                            self.assertGreaterEqual(a.money[i],0)
                    self.assertEqual(a.phase,'done')
                    self.assertTrue(all(11<=len(t)<=cap for t in a.teams))
                    self.assertEqual(sorted(a.teams[0]+a.teams[1]+a.pool),list(range(1,2*cap+1)))


if __name__=='__main__':
    unittest.main()
