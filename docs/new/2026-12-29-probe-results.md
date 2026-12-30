# probe results


##  probes

```
just probe-osc

just probe-osc --set

just probe-osc --json
```

## Apple Terminal

```
just probe-osc
probe-osc — the pair, read (and optionally written)
  host            xterm-256color · truecolor · Apple_Terminal
  tty             120×30
  OSC 11;? bg     answered in 1ms   #212734   rgb:213d/2743/33e7
  OSC 10;? fg     answered in 0ms   #e6e6e6   rgb:e6ce/e6ce/e6ce
  verdict         QUERY OK — both values answered; ownership was not tested (--set)
```

```
just probe-osc --set
probe-osc — the pair, read (and optionally written)
  host            xterm-256color · truecolor · Apple_Terminal
  tty             120×30
  OSC 11;? bg     answered in 1ms   #212734   rgb:213d/2743/33e7
  OSC 10;? fg     answered in 0ms   #e6e6e6   rgb:e6ce/e6ce/e6ce
  set + restore   set took in 0ms · restored exactly
                  the set takes effect and the restore returns the host's own value
  verdict         OWNED-ABLE — the ground can be taken and given back
```

```
just probe-osc --json
{
  "host": {
    "TERM": "xterm-256color",
    "COLORTERM": "truecolor",
    "TERM_PROGRAM": "Apple_Terminal"
  },
  "mux": null,
  "size": {
    "cols": 120,
    "rows": 30
  },
  "queries": {
    "bg": {
      "ms": 0.7562079999999991,
      "hex": "#212734",
      "raw": "rgb:213d/2743/33e7"
    },
    "fg": {
      "ms": 0.10241699999999909,
      "hex": "#e6e6e6",
      "raw": "rgb:e6ce/e6ce/e6ce"
    }
  },
  "set": null,
  "verdict": "QUERY OK — both values answered; ownership was not tested (--set)"
}
```

## ghosty 

```
just probe-osc
probe-osc — the pair, read (and optionally written)
  host            xterm-ghostty · truecolor · ghostty
  tty             129×30
  OSC 11;? bg     answered in 1ms   #221f1c   rgb:2222/1f1f/1c1c
  OSC 10;? fg     answered in 0ms   #d6cfc4   rgb:d6d6/cfcf/c4c4
  verdict         QUERY OK — both values answered; ownership was not tested (--set)
```

```
just probe-osc --set
probe-osc — the pair, read (and optionally written)
  host            xterm-ghostty · truecolor · ghostty
  tty             129×30
  OSC 11;? bg     answered in 1ms   #221f1c   rgb:2222/1f1f/1c1c
  OSC 10;? fg     answered in 0ms   #d6cfc4   rgb:d6d6/cfcf/c4c4
  set + restore   set took in 0ms · restored exactly
                  the set takes effect and the restore returns the host's own value
  verdict         OWNED-ABLE — the ground can be taken and given back
```

```
just probe-osc --json
{
  "host": {
    "TERM": "xterm-ghostty",
    "COLORTERM": "truecolor",
    "TERM_PROGRAM": "ghostty"
  },
  "mux": null,
  "size": {
    "cols": 129,
    "rows": 30
  },
  "queries": {
    "bg": {
      "ms": 0.794791,
      "hex": "#221f1c",
      "raw": "rgb:2222/1f1f/1c1c"
    },
    "fg": {
      "ms": 0.06970900000000135,
      "hex": "#d6cfc4",
      "raw": "rgb:d6d6/cfcf/c4c4"
    }
  },
  "set": null,
  "verdict": "QUERY OK — both values answered; ownership was not tested (--set)"
}
```

## zed terminal

```
just probe-osc
probe-osc — the pair, read (and optionally written)
  host            xterm-256color · truecolor · zed
  tty             84×17
  OSC 11;? bg     answered in 1ms   #32302f   rgb:3232/3030/2f2f
  OSC 10;? fg     answered in 4ms   #ebdbb2   rgb:ebeb/dbdb/b2b2
  verdict         QUERY OK — both values answered; ownership was not tested (--set)
```

```
just probe-osc --set
probe-osc — the pair, read (and optionally written)
  host            xterm-256color · truecolor · zed
  tty             84×17
  OSC 11;? bg     answered in 1ms   #32302f   rgb:3232/3030/2f2f
  OSC 10;? fg     answered in 4ms   #ebdbb2   rgb:ebeb/dbdb/b2b2
  set + restore   set took in 5ms · restored exactly
                  the set takes effect and the restore returns the host's own value
  verdict         OWNED-ABLE — the ground can be taken and given back
```

```
just probe-osc --json
{
  "host": {
    "TERM": "xterm-256color",
    "COLORTERM": "truecolor",
    "TERM_PROGRAM": "zed"
  },
  "mux": null,
  "size": {
    "cols": 84,
    "rows": 17
  },
  "queries": {
    "bg": {
      "ms": 0.7787499999999987,
      "hex": "#32302f",
      "raw": "rgb:3232/3030/2f2f"
    },
    "fg": {
      "ms": 4.55475,
      "hex": "#ebdbb2",
      "raw": "rgb:ebeb/dbdb/b2b2"
    }
  },
  "set": null,
  "verdict": "QUERY OK — both values answered; ownership was not tested (--set)"
}
```

## apple terminal light theme

```
just probe-osc --set
probe-osc — the pair, read (and optionally written)
 host            xterm-256color · truecolor · Apple_Terminal
 tty             204×58
 OSC 11;? bg     answered in 1ms   #ffffff   rgb:ffff/ffff/ffff
 OSC 10;? fg     answered in 0ms   #3a4851   rgb:3aba/4854/5149
 set + restore   set took in 0ms · restored exactly
                 the set takes effect and the restore returns the host's own value
 verdict         OWNED-ABLE — the ground can be taken and given back
```


