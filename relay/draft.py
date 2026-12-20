"""One server-owned auction per room. Player profiles stay on the encrypted channel."""
import re
import secrets


class InvalidDraft(ValueError):
    pass


def require(test):
    if not test:
        raise InvalidDraft("Invalid draft action")


def integer(value, low, high):
    return type(value) is int and low <= value <= high


def settings(msg):
    require(type(msg) is dict and set(msg) == {"op", "budget", "cap", "ids", "rosterHash"})
    ids, budget, cap = msg["ids"], msg["budget"], msg["cap"]
    require(type(budget) is int and budget in (100, 200) and integer(cap, 11, 15))
    require(type(ids) is list and 2 * cap <= len(ids) <= 99)
    require(all(integer(n, 1, 99) for n in ids) and len(set(ids)) == len(ids))
    require(type(msg["rosterHash"]) is str and re.fullmatch("[0-9a-f]{64}", msg["rosterHash"]))
    return budget, cap, ids, msg["rosterHash"]


class Auction:
    def __init__(self, config):
        budget, self.cap, ids, _ = config
        self.cost = budget // 20
        self.money = [budget, budget]
        self.limit = [11, 11]
        self.stopped = [False, False]
        self.teams = [[], []]
        self.pool = ids.copy()
        secrets.SystemRandom().shuffle(self.pool)
        self.round = self.revision = 0
        self.phase, self.turn = "coin", 1
        self.face = self.call = self.winner = self.opener = None
        self.bid = self.current = None
        self.history = []

    def view(self):
        # Never expose future draws, random state or either connection ticket.
        return dict(op="state", rev=self.revision, stage=self.phase, turn=self.turn,
                    money=self.money.copy(), limits=self.limit.copy(), cap=self.cap,
                    cost=self.cost, teams=[t.copy() for t in self.teams],
                    round=self.round, remaining=len(self.pool), player=self.current,
                    bid=self.bid, face=self.face, call=self.call, winner=self.winner,
                    opener=self.opener, history=self.history.copy())

    def available(self, side):
        return len(self.teams[side]) < self.limit[side]

    def bonus(self, side):
        return (not self.stopped[side] and not self.available(side)
                and self.limit[side] < self.cap and self.money[side] >= self.cost)

    def award(self, side, reason, price=0):
        # A give always charges the opposite side. Only the final offer settles.
        payer = 1 - side if reason == "give" else side
        require(self.available(side) and self.current == self.pool[-1])
        require(integer(price, 0, self.money[payer]))
        self.money[payer] -= price
        self.teams[side].append(self.pool.pop())
        self.history.append([self.current, side, reason, price])
        self.current = self.bid = None
        self.opener = 1 - self.opener

    def advance(self):
        # Never draw the next player until both sides have settled any slot
        # decisions. A paid slot stays open even if the fee used the last dollar.
        while True:
            if not self.pool:
                self.phase = "done" if min(map(len, self.teams)) >= 11 else "short"
                self.turn = None
                return
            for side in (self.opener, 1 - self.opener):
                if self.bonus(side):
                    self.phase, self.turn = "bonus", side
                    return
            seats = [s for s in (self.opener, 1 - self.opener) if self.available(s)]
            if not seats:
                self.phase, self.turn = "done", None
                return
            self.current = self.pool[-1]
            self.round += 1
            if len(seats) == 1:
                self.award(seats[0], "free")
                continue
            if not any(self.money):
                self.stopped = [True, True]
                self.award(self.opener, "auto")
                continue
            if not all(self.money):
                self.phase, self.turn = "allocate", int(self.money[0] == 0)
                return
            self.phase, self.turn = "open", self.opener
            return

    def act(self, side, msg):
        require(side == self.turn and type(msg) is dict and type(msg.get("op")) is str)
        require(integer(msg.get("rev"), 0, 10000) and msg["rev"] == self.revision)
        op, stage, other = msg["op"], self.phase, 1 - side
        pricing = op in ("bid", "give", "raise", "return")
        require(set(msg) == ({"op", "rev", "amount"} if pricing else {"op", "rev"}))
        allowed = {
            "coin": ("heads", "tails"), "order": ("first", "second"),
            "open": ("bid", "give"), "keep": ("raise", "pass", "give"),
            "give": ("return", "accept"), "allocate": ("take", "gift"),
            "bonus": ("buy", "stop"),
        }
        require(op in allowed.get(stage, ()))
        if stage == "coin":
            self.call, self.face = op, secrets.choice(("heads", "tails"))
            self.winner = self.turn = int(self.call == self.face)
            self.phase = "order"
        elif stage == "order":
            self.opener = side if op == "first" else other
            self.advance()
        elif stage == "bonus":
            require(self.bonus(side))
            if op == "stop":
                self.stopped[side] = True
            else:
                self.money[side] -= self.cost
                self.limit[side] += 1
            self.advance()
        elif stage == "allocate":
            require(self.money[side] > 0 and self.money[other] == 0)
            self.award(side if op == "take" else other, "free")
            self.advance()
        elif pricing:
            amount = msg["amount"]
            require(integer(amount, 0 if stage == "open" else self.bid + 1, self.money[side]))
            self.bid, self.turn = amount, other
            self.phase = "give" if op in ("give", "return") else "keep"
            if self.phase == "give" and self.money[other] <= amount:
                self.award(other, "give", amount)
                self.advance()
        else:
            self.award(other if op == "pass" else side, self.phase, self.bid)
            self.advance()
        self.revision += 1


class DraftRoom:
    """The authenticated socket supplies the side. No command can set a balance or draw."""
    def __init__(self):
        self.settings = [None, None]
        self.auction = None
        self.ready = None
        self.started = False

    def receive(self, side, msg):
        # Return (destination, message). None broadcasts in the same order to both.
        require(type(msg) is dict and not self.started)
        if not self.auction:
            require(self.settings[side] is None and msg.get("op") == ("join" if side else "setup"))
            config = settings(msg)
            if self.settings[1 - side] is not None:
                require(config == self.settings[1 - side])
            self.settings[side] = config
            if not all(self.settings):
                return None, None
            self.auction = Auction(self.settings[0])
        elif self.auction.phase == "done":
            return self.lineup(side, msg)
        else:
            self.auction.act(side, msg)
        return None, self.auction.view()

    def lineup(self, side, msg):
        # Permit the existing lobby to revise time and difficulty or reopen a
        # selection. Both seats must start with exactly the last confirmed Red XI.
        require(msg.get("op") == ("ready" if side else "start"))
        fields = {"op", "revision", "minutes", "level"}
        require(set(msg) == fields | ({"pick"} if side else {"blue", "red"}))
        require(integer(msg["revision"], 0, 1000000) and integer(msg["minutes"], 1, 90)
                and integer(msg["level"], 0, 2))
        for seat, pick in ([(1, msg["pick"])] if side else [(0, msg["blue"]), (1, msg["red"])]):
            require(type(pick) is dict and set(pick) == {"numbers", "plan", "shape"})
            ids = pick["numbers"]
            require(type(ids) is list and len(ids) == 11 and all(integer(n, 1, 99) for n in ids))
            require(len(set(ids)) == 11 and set(ids) <= set(self.auction.teams[seat]))
            require(pick["plan"] in ("balanced", "defending", "attacking"))
            require(pick["shape"] in ("4-3-3", "4-4-2", "3-5-2", "5-3-2", "4-2-3-1",
                                      "4-1-4-1", "3-4-3", "4-3-1-2"))
        if side:
            require(not self.ready or msg["revision"] > self.ready["revision"])
            self.ready = msg
            return 0, msg
        require(self.ready and self.ready["pick"] == msg["red"])
        require(all(self.ready[k] == msg[k] for k in ("revision", "minutes", "level")))
        self.started = True
        return None, msg
