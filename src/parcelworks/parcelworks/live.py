"""Online parcel navigation shared by the ROS node and the compiled browser app.

Only the crowd simulator owns a random source. The controller sees observations,
fixed walkway geometry and the fleet's A* cell reservations. No future poses.
"""
STEPS = 8
CLEARANCE = 1.38
ROBOT_GAP = 1.95
BAYS = [
    [-57, -51, -27, -51, [-1, 1]],
    [-27, -45, -27, -24, [1]],
    [-27, -24, -27, -15, [-1, 1]],
    [-27, -9, -27, 33, [-1, 1]],
]


def same(a, b):
    return a[0] == b[0] and a[1] == b[1]


def clamp(v, low, high):
    return max(low, min(v, high))


def smooth(t):
    return t*t*(3-2*t)


class Walker:
    def __init__(self, line, crowd):
        self.x0, self.z0, self.x1, self.z1, mid, self.speed = line
        dx = self.x1 - self.x0
        dz = self.z1 - self.z0
        self.span = abs(dx) + abs(dz)
        self.ax = dx / self.span
        self.az = dz / self.span
        # Start near the modelled walking flow, with a fresh phase per order.
        phase = (self.span/2 - mid*self.speed + crowd.draw()*3 - 1.5) % (2*self.span)
        self.sign = 1 if phase < self.span else -1
        self.along = min(phase, 2*self.span-phase)
        self.stride = 0
        self.pause = 0
        self.cooldown = int(crowd.draw()*24)
        self.turns = 0
        self.once = False
        self.observe()

    def observe(self):
        v = 0 if self.pause else self.speed*self.sign
        self.x = self.x0 + self.ax*self.along
        self.z = self.z0 + self.az*self.along
        # Current position, velocity, walking speed limit and pavement bounds.
        return [self.x, self.z, self.ax*v, self.az*v, self.speed,
                min(self.x0,self.x1), max(self.x0,self.x1),
                min(self.z0,self.z1), max(self.z0,self.z1)]

    def advance(self, crowd):
        if self.pause:
            self.pause -= 1
            return
        if self.once and self.along >= self.span:
            return
        self.cooldown -= 1
        if not self.once and self.cooldown <= 0 and crowd.draw() < .019:
            self.sign = -self.sign
            self.turns += 1
            self.pause = 3
            self.cooldown = 24
            return
        last = self.along
        self.along = clamp(last+self.sign*self.speed/STEPS, 0, self.span)
        self.stride += abs(self.along-last)
        if self.along == 0 or self.along == self.span:
            if self.once:
                self.sign = 0
            else:
                self.sign = -self.sign
                self.pause = 4 + int(crowd.draw()*9)
                self.cooldown = 16


class Crowd:
    def __init__(self, lines, seed):
        self.seed = seed % 2147483646 + 1
        self.walkers = []
        for line in lines:
            self.walkers.append(Walker(line, self))

    def draw(self):
        # The small integer product is exact in both Python and JavaScript.
        self.seed = self.seed * 48271 % 2147483647
        return self.seed / 2147483647

    def observations(self):
        return [w.observe() for w in self.walkers]

    def step(self):
        for w in self.walkers:
            w.advance(self)
            w.observe()

    def cross(self, x, side):
        w = Walker([x,-51-side*3.375,x,-51+side*3.375,0,1.35], self)
        w.along = 0
        w.once = True
        w.sign = 1
        w.observe()
        self.walkers.append(w)


def offsets(a, b, c):
    choices = [0]
    if abs(c[0]-a[0])+abs(c[1]-a[1]) != 6 or (a[0]!=c[0] and a[1]!=c[1]):
        return choices
    for bay in BAYS:
        if (bay[0] <= a[0] <= bay[2] and bay[1] <= a[1] <= bay[3] and
                bay[0] <= c[0] <= bay[2] and bay[1] <= c[1] <= bay[3]):
            for sign in bay[4]:
                choices.append(sign*1.4)
                choices.append(sign*.95)
    return choices


def shifted(p, horizontal, delta):
    return [p[0],p[1]+delta] if horizontal else [p[0]+delta,p[1]]


def safe_stop(p, h):
    # Every endpoint must remain available if a following robot has to queue.
    dx = max(0, p[0]-h[6], h[5]-p[0])
    dz = max(0, p[1]-h[8], h[7]-p[1])
    return dx*dx + dz*dz >= CLEARANCE*CLEARANCE


def safe_segment(a, b, h, dt):
    # A pedestrian may reverse or stop immediately. Bound every position
    # reachable before this short segment ends, clipped to the pavement.
    reach = dt*h[4]
    dx = max(0, min(a[0],b[0])-min(h[0]+reach,h[6]),
             max(h[0]-reach,h[5])-max(a[0],b[0]))
    dz = max(0, min(a[1],b[1])-min(h[1]+reach,h[8]),
             max(h[1]-reach,h[7])-max(a[1],b[1]))
    return dx*dx+dz*dz >= CLEARANCE*CLEARANCE


def cost(p, h, dt):
    # Constant velocity is a preference, never a guarantee of clearance.
    dx = p[0]-clamp(h[0]+dt*h[2],h[5],h[6])
    dz = p[1]-clamp(h[1]+dt*h[3],h[7],h[8])
    return max(0, 4.4-dx*dx-dz*dz)


class Bot:
    def __init__(self, path):
        self.path = path
        self.index = 0
        self.pos = path[0]
        self.lateral = 0
        self.target = 0
        self.wait = ''
        self.moving = False
        self.distance = 0
        self.extra = 0
        self.state = ''
        self.intent = [self.pos]

    def done(self):
        return self.index == len(self.path)-1

    def point(self, ahead):
        return self.path[min(self.index+ahead, len(self.path)-1)]

    def choose(self, obs, phase):
        a = self.point(0)
        b = self.point(1)
        c = self.point(2)
        horizontal = a[1] == b[1]
        near = []
        for h in obs:
            if abs(h[0]-self.pos[0]) < 10 and abs(h[1]-self.pos[1]) < 10:
                near.append(h)
        best = 100000
        plan = []
        steering = self.target
        for target in offsets(a,b,c):
            # Keep a continuous steering profile. A late observation may
            # shorten or extend a pass, but never teleport to the other side.
            if phase and abs(target-self.lateral) > 1.41*(1-smooth(phase/STEPS))+.0001 and target != self.target:
                continue
            if abs(target-self.origin) > 1.41:
                continue
            stop = shifted(b,horizontal,target)
            valid = True
            for h in obs:
                if target != 0 and not safe_stop(stop,h):
                    valid = False
                    break
            if not valid:
                continue
            score = abs(target)*.55 + abs(target-self.target)*.12
            preview = [self.pos]
            last = self.pos
            for k in range(phase+1,STEPS+1):
                f = k/STEPS
                dt = (k-phase)/STEPS
                # Refit from the current offset when the target changes.
                q = (smooth(f)-smooth(phase/STEPS))/(1-smooth(phase/STEPS))
                delta = self.lateral + (target-self.lateral)*q
                p = shifted([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f],horizontal,delta)
                for h in near:
                    if not safe_segment(last,p,h,dt):
                        valid = False
                        break
                    score += cost(p,h,dt)*.08
                if not valid:
                    break
                preview.append(p)
                last = p
            if not valid:
                continue
            # Look beyond the next waypoint before committing to a side.
            for h in near:
                for k in range(1,5):
                    f = k/5
                    p = shifted([b[0]+(c[0]-b[0])*f,b[1]+(c[1]-b[1])*f],horizontal,target)
                    score += cost(p,h,1-phase/STEPS+f)
            if score < best:
                best = score
                steering = target
                plan = preview
        if len(plan) == 0:
            return False
        self.target = steering
        self.intent = plan
        return True

    def prepare(self, obs, phase):
        if phase == 0:
            self.wait = ''
            self.intent = [self.pos]
            self.origin = self.lateral
            self.moving = not self.done() and not same(self.point(0),self.point(1))
        if self.moving and not self.choose(obs, phase):
            # Continue the already certified part of a move if a numerical
            # tie eliminates an option. Never change cell halfway through it.
            if phase and len(self.intent)>2:
                self.intent = self.intent[1:]
                return
            self.wait = 'pedestrian'
            self.moving = False

    def blocked(self, fleet):
        target = self.point(1)
        for other in fleet:
            if other is self:
                continue
            # Preserve A* reservation order when a leader loses time.
            first = other.index + (1 if other.moving else 0)
            for j in range(first,min(self.index+1,len(other.path))):
                if same(target, other.path[j]):
                    return True
        return False

    def advance(self, phase):
        self.state = self.wait
        if self.moving:
            a = self.point(0)
            b = self.point(1)
            p = self.intent[1]
            self.distance += ((p[0]-self.pos[0])**2+(p[1]-self.pos[1])**2)**.5
            self.pos = p
            self.lateral = p[1]-a[1] if a[1]==b[1] else p[0]-a[0]
            if abs(self.lateral)>.01 or self.target != 0:
                self.state = 'pass'
        if phase == STEPS-1 and not self.done():
            if self.wait:
                self.extra += 1
            else:
                self.index += 1


class Controller:
    def __init__(self, paths):
        self.bots = [Bot(p) for p in paths]
        self.frame = 0

    def step(self, obs):
        phase = self.frame % STEPS
        for bot in self.bots:
            bot.prepare(obs, phase)
        if phase == 0:
            changed = True
            while changed:
                changed = False
                for bot in self.bots:
                    if bot.moving and bot.blocked(self.bots):
                        bot.wait = 'queue'
                        bot.intent = [bot.pos]
                        bot.moving = False
                        bot.target = bot.lateral
                        changed = True
        for bot in self.bots:
            bot.advance(phase)
        self.frame += 1


def approach(bot):
    """The first market approach provides a place to invite another shopper."""
    if bot.pos[0] < -50 or bot.pos[1] > -49 or bot.point(1)[0] <= bot.point(0)[0]:
        return False
    return bot.point(0)[0] < -42

# Dedicated, one-way collection aisles in metres. Index order matches the
# counter names in the storefront. Each stop reserves time for the transfer.
MARKET_STOPS = [[-18, -45], [-12, -45], [-6, -45], [0, -45], [6, -45]]
STORE_STOPS = [[-15, 48], [-15, 54], [-15, 60]]
MARKET_ITEMS = [["rice"], ["toast", "kopi"], ["eggs", "kaya"], ["chicken"], ["milk", "tofu", "fish"]]
STORE_ITEMS = [MARKET_ITEMS[0], MARKET_ITEMS[2], MARKET_ITEMS[4]]
TRANSFER = 4


def connect(path, end):
    x, z = path[len(path)-1]
    while x != end[0] or z != end[1]:
        if x != end[0]:
            x += 3 if x < end[0] else -3
        else:
            z += 3 if z < end[1] else -3
        path.append([x, z])


def conflicts(path, reserved, hold):
    for other in reserved:
        for k in range(1, max(len(path)+hold, len(other))):
            i = clamp(k-hold, 0, len(path)-1)
            j = min(k, len(other)-1)
            if same(path[i], other[j]):
                return True
            if i and same(path[i-1], other[j]) and same(path[i], other[j-1]):
                return True
    return False


def collection_routes(routes, selected, stations, supermarket, closed, earliest):
    """Expand outdoor trips, then reserve the whole fleet including loading."""
    paths = []
    for i in range(len(routes)):
        # Drop timing loops from the original A* legs before reserving anew.
        original = []
        leg = 0
        for point in routes[i]:
            for k in range(leg, len(original)):
                if same(original[k], point):
                    original = original[:k]
                    break
            original.append(point)
            if same(point, [-27, -51]):
                leg = len(original)-1
        end = original[len(original)-1]
        shop = supermarket and i == selected
        path = [original[0]]
        if shop:
            # Reach Block 71 down the Block 67 side of the amphitheatre.
            connect(path, [-57, -12])
            connect(path, [-27, -12])
            connect(path, [-27, 39])
            connect(path, [-15, 39])
        else:
            for p in original:
                if not same(p, path[len(path)-1]):
                    path.append(p)
                if same(p, [-27, -51]):
                    break
            connect(path, [-27, -45])
        counters = STORE_STOPS if shop else MARKET_STOPS
        stops = stations if i == selected else [[1], [0], [4]][i]
        for index in stops:
            connect(path, counters[index])
            for tick in range(TRANSFER):
                path.append(counters[index])
        if shop:
            connect(path, [-15, 63])
            connect(path, [-12, 63])
            connect(path, [-12, 39])
            if end[1] != 39:
                connect(path, [-27, 39])
                connect(path, [-27, -12])
                if end[1] == -51:
                    if closed:
                        connect(path, [-57, -12])
                        connect(path, [-57, -51])
                    else:
                        connect(path, [-27, -51])
            connect(path, end)
        else:
            connect(path, [9, -45])
            connect(path, [9, -51])
            if end[1] == -51:
                connect(path, end)
            else:
                connect(path, [-27, -51])
                past = False
                for p in original:
                    if past and not same(p, path[len(path)-1]):
                        path.append(p)
                    if same(p, [-27, -51]):
                        past = True
        paths.append(path)
    # Prioritise the user's order, keeping late departures at their own bay.
    reserved = []
    priority = [selected, (selected+1)%3, (selected+2)%3]
    # A closure makes Block 66 a through-route to 71. Reserve that dock last.
    if closed:
        for i in range(3):
            if same(paths[i][len(paths[i])-1], [-39, -12]):
                priority.remove(i)
                priority.append(i)
    for i in priority:
        path = paths[i]
        hold = max(0, earliest+1-len(path)) if i == selected else 0
        while conflicts(path, reserved, hold):
            hold += 1
            if hold > 300:
                raise ValueError("No collection slot")
        prefix = [path[0] for k in range(hold)]
        for p in path:
            prefix.append(p)
        paths[i] = prefix
        reserved.append(paths[i])
    return paths
