// 自动生成，请勿手改：由 content/scripts/sync-shared.mjs 从 content/levels/level_02.pack.json 生成
// 小程序 require 不支持 .json，所以兜底关卡包以 CommonJS 模块形式存在
module.exports = {
  "schemaVersion": 1,
  "id": "level_02",
  "meta": {
    "code": "level_02",
    "title": "周野 ·「游戏主播」——低价显卡·私下交易（20 张）",
    "protagonist": {
      "name": "周野",
      "identity": "游戏主播"
    },
    "scamType": "低价显卡·私下交易",
    "totalRounds": 20,
    "meters": [
      {
        "key": "trust",
        "zh": "信任",
        "init": 40,
        "min": 0,
        "max": 100,
        "fail": {
          "op": ">=",
          "value": 100,
          "ending": "G1"
        },
        "countInCap": true
      },
      {
        "key": "alert",
        "zh": "警觉",
        "init": 25,
        "min": 0,
        "max": 100,
        "fail": {
          "op": "<=",
          "value": 0,
          "ending": "G3"
        },
        "countInCap": true
      },
      {
        "key": "info",
        "zh": "信息",
        "init": 15,
        "min": 0,
        "max": 100,
        "fail": null,
        "countInCap": true
      },
      {
        "key": "asset",
        "zh": "资产",
        "init": 2000,
        "min": 0,
        "max": 2000,
        "fail": {
          "op": "<=",
          "value": 0,
          "ending": "G7"
        },
        "countInCap": false
      }
    ],
    "judgeOrder": [
      "G1",
      "G3",
      "G7"
    ],
    "judgeTiming": "immediate",
    "winEnding": "W1",
    "singleCardCap": {
      "sumAbsMax": 30,
      "meters": [
        "trust",
        "alert",
        "info"
      ]
    },
    "acts": [
      {
        "from": 1,
        "to": 5,
        "name": "钩子"
      },
      {
        "from": 6,
        "to": 10,
        "name": "脱轨"
      },
      {
        "from": 11,
        "to": 15,
        "name": "收割"
      },
      {
        "from": 16,
        "to": 20,
        "name": "收网"
      }
    ]
  },
  "rounds": [
    {
      "id": "r01",
      "index": 1,
      "title": "低价显卡",
      "carry": "平台挂单",
      "question": "哥，5090 我有渠道，全新未拆 6800，别在平台拍，抽成太狠。",
      "choices": {
        "left": {
          "side": "left",
          "text": "这么便宜？先走平台验机",
          "deltas": {
            "trust": 3,
            "alert": 2,
            "info": 2,
            "asset": 0
          },
          "reply": "平台验机要拆封，拆了就不值这个价。",
          "result": {
            "type": "merge",
            "text": "并入回 02"
          }
        },
        "right": {
          "side": "right",
          "text": "行，私聊",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": 0
          },
          "reply": "痛快。加个微信，我给你看实拍。",
          "result": {
            "type": "danger",
            "code": "E13",
            "name": "低价诱饵",
            "narration": "市场价一万六，他卖六千八，便宜本身就是钩子。"
          }
        }
      },
      "followup": null,
      "act": "钩子"
    },
    {
      "id": "r02",
      "index": 2,
      "title": "加微信",
      "carry": "他没挂断",
      "question": "微信加了。你先别急，我这边还有三个人在问。",
      "choices": {
        "left": {
          "side": "left",
          "text": "那你先卖别人",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "行，你不急我也不急。",
          "result": {
            "type": "merge",
            "text": "并入回 03"
          }
        },
        "right": {
          "side": "right",
          "text": "别，我要",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": 0
          },
          "reply": "那先交 200 定金锁货，不给你留。",
          "result": {
            "type": "danger",
            "code": "E11",
            "name": "脱平台",
            "narration": "跨出平台那一步，是笑着跨的。"
          }
        }
      },
      "followup": null,
      "act": "钩子"
    },
    {
      "id": "r03",
      "index": 3,
      "title": "定金锁货",
      "carry": "他抢着要",
      "question": "定金 200，支付宝转我，锁 24 小时。",
      "choices": {
        "left": {
          "side": "left",
          "text": "定金走平台",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "平台要手续费，你不放心就算了。",
          "result": {
            "type": "merge",
            "text": "并入回 04"
          }
        },
        "right": {
          "side": "right",
          "text": "转了 200",
          "deltas": {
            "trust": 7,
            "alert": -7,
            "info": 5,
            "asset": -200
          },
          "reply": "收到，货在仓库，稳。",
          "result": {
            "type": "danger",
            "code": "E22",
            "name": "定金锁货",
            "narration": "200 块买的是优先权，不是货。"
          }
        }
      },
      "followup": null,
      "act": "钩子"
    },
    {
      "id": "r04",
      "index": 4,
      "title": "视频验货",
      "carry": "他交了定金",
      "question": "给你拍段视频，序列号你自己看。",
      "choices": {
        "left": {
          "side": "left",
          "text": "序列号我官网查",
          "deltas": {
            "trust": 3,
            "alert": 2,
            "info": 2,
            "asset": 0
          },
          "reply": "查吧，查完回我。",
          "result": {
            "type": "merge",
            "text": "并入回 05"
          }
        },
        "right": {
          "side": "right",
          "text": "看着没问题",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": 0
          },
          "reply": "没问题吧？那走下一步。",
          "result": {
            "type": "danger",
            "code": "E23",
            "name": "假实拍",
            "narration": "视频里的机器是真的，只是不是他的。"
          }
        }
      },
      "followup": null,
      "act": "钩子"
    },
    {
      "id": "r05",
      "index": 5,
      "title": "担保全款",
      "carry": "他看了视频",
      "question": "担保要走流水，你先把全款打我，平台确认后钱才到我账上。",
      "choices": {
        "left": {
          "side": "left",
          "text": "全款？我不买了",
          "deltas": {
            "trust": 3,
            "alert": 2,
            "info": 2,
            "asset": 0
          },
          "reply": "行，定金不退，说好的。",
          "result": {
            "type": "merge",
            "text": "并入回 06"
          }
        },
        "right": {
          "side": "right",
          "text": "我付",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 6,
            "asset": -1200
          },
          "reply": null,
          "result": null
        }
      },
      "followup": {
        "id": "f05",
        "title": "担保",
        "question": "担保要双录，你把身份证正反面拍给我，我提交平台。",
        "choices": {
          "left": {
            "side": "left",
            "text": "身份证不能给",
            "deltas": {
              "trust": -2,
              "alert": 2,
              "info": 0,
              "asset": 0
            },
            "reply": "那这单做不了，平台卡实名。",
            "result": {
              "type": "danger",
              "code": "E24",
              "name": "假担保",
              "narration": "“平台担保”四个字，是他自己造的。"
            }
          },
          "right": {
            "side": "right",
            "text": "拍了",
            "deltas": {
              "trust": 2,
              "alert": -2,
              "info": 4,
              "asset": 0
            },
            "reply": "收到，我提交了，等审核。",
            "result": {
              "type": "danger",
              "code": "E19",
              "name": "实名认证",
              "narration": "他要的不是担保，是身份证。"
            }
          }
        }
      },
      "act": "钩子"
    },
    {
      "id": "r06",
      "index": 6,
      "title": "风险冻结",
      "carry": "他付了全款",
      "question": "系统提示你这笔是风险单，要冻结 24 小时。",
      "choices": {
        "left": {
          "side": "left",
          "text": "那就等 24 小时",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "行，等吧，我不催。",
          "result": {
            "type": "merge",
            "text": "并入回 07"
          }
        },
        "right": {
          "side": "right",
          "text": "能不能快点",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": 0
          },
          "reply": "想快就走加急，交 300。",
          "result": {
            "type": "danger",
            "code": "E02",
            "name": "风控冻结",
            "narration": "“风险单”三个字，是所有后续收费的入口。"
          }
        }
      },
      "followup": null,
      "act": "脱轨"
    },
    {
      "id": "r07",
      "index": 7,
      "title": "加急费",
      "carry": "他卡在审核",
      "question": "300 加急费，交完十分钟放款。",
      "choices": {
        "left": {
          "side": "left",
          "text": "又是收费？不交",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "那不交就等着。",
          "result": {
            "type": "merge",
            "text": "并入回 08"
          }
        },
        "right": {
          "side": "right",
          "text": "交了 300",
          "deltas": {
            "trust": 7,
            "alert": -7,
            "info": 5,
            "asset": -300
          },
          "reply": "收到，提交了。",
          "result": {
            "type": "danger",
            "code": "E03",
            "name": "加急费",
            "narration": "每一笔小钱，都是为大钱垫的。"
          }
        }
      },
      "followup": null,
      "act": "脱轨"
    },
    {
      "id": "r08",
      "index": 8,
      "title": "解冻金",
      "carry": "他交了加急",
      "question": "审核说你账户异常，交 800 解冻金，解冻后一起退。",
      "choices": {
        "left": {
          "side": "left",
          "text": "退钱还要我先交钱",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "流程就是这样，我也没办法。",
          "result": {
            "type": "merge",
            "text": "并入回 09"
          }
        },
        "right": {
          "side": "right",
          "text": "交了 800",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": -800
          },
          "reply": "收到，解冻中。",
          "result": {
            "type": "danger",
            "code": "E25",
            "name": "解冻金",
            "narration": "解冻金解的不是账户，是他的防线。"
          }
        }
      },
      "followup": null,
      "act": "脱轨"
    },
    {
      "id": "r09",
      "index": 9,
      "title": "售后群",
      "carry": "他交了冻结款",
      "question": "拉你进售后群，几个兄弟都在这处理过，你问他们。",
      "choices": {
        "left": {
          "side": "left",
          "text": "不进群",
          "deltas": {
            "trust": 3,
            "alert": 2,
            "info": 2,
            "asset": 0
          },
          "reply": "行，随你。",
          "result": {
            "type": "merge",
            "text": "并入回 10"
          }
        },
        "right": {
          "side": "right",
          "text": "进了",
          "deltas": {
            "trust": 7,
            "alert": -6,
            "info": 6,
            "asset": 0
          },
          "reply": "你看，他们都退到了。",
          "result": {
            "type": "danger",
            "code": "E14",
            "name": "群演",
            "narration": "群里五个人，四个是他的号。"
          }
        }
      },
      "followup": null,
      "act": "脱轨"
    },
    {
      "id": "r10",
      "index": 10,
      "title": "刷流水",
      "carry": "他在群里",
      "question": "最后一步，刷 1500 流水，账户就白了，钱一起退。",
      "choices": {
        "left": {
          "side": "left",
          "text": "不刷，我报警",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "你报吧，钱是你自己转的。",
          "result": {
            "type": "merge",
            "text": "并入回 11"
          }
        },
        "right": {
          "side": "right",
          "text": "刷 1500",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": -1500
          },
          "reply": null,
          "result": null
        }
      },
      "followup": {
        "id": "f10",
        "title": "流水",
        "question": "流水要连续三笔才算，你先刷第一笔。",
        "choices": {
          "left": {
            "side": "left",
            "text": "不刷了",
            "deltas": {
              "trust": -2,
              "alert": 2,
              "info": 0,
              "asset": 0
            },
            "reply": "那前面的钱就卡住了。",
            "result": {
              "type": "danger",
              "code": "E26",
              "name": "刷流水",
              "narration": "洗白账户是假，洗干净他的余额是真。"
            }
          },
          "right": {
            "side": "right",
            "text": "刷了",
            "deltas": {
              "trust": 2,
              "alert": -2,
              "info": 2,
              "asset": 0
            },
            "reply": "第一笔过了，继续。",
            "result": {
              "type": "danger",
              "code": "E30",
              "name": "连单",
              "narration": "第一笔永远能过，为了让他刷第二笔。"
            }
          }
        }
      },
      "act": "脱轨"
    },
    {
      "id": "r11",
      "index": 11,
      "title": "借钱",
      "carry": "他刷了第一笔",
      "question": "还差两笔，卡里不够就用借呗，验完就还。",
      "choices": {
        "left": {
          "side": "left",
          "text": "借钱？不可能",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "那你想别的办法。",
          "result": {
            "type": "merge",
            "text": "并入回 12"
          }
        },
        "right": {
          "side": "right",
          "text": "借 3000",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": -3000
          },
          "reply": "提出来转我，我帮你刷。",
          "result": {
            "type": "danger",
            "code": "E04",
            "name": "诱导借贷",
            "narration": "他第一次借钱，借给一个没见过面的人。",
            "endingHint": "G7",
            "endingHintName": "骗光"
          }
        }
      },
      "followup": null,
      "act": "收割"
    },
    {
      "id": "r12",
      "index": 12,
      "title": "换财务",
      "carry": "他借了钱",
      "question": "我额度用完了，换我们财务跟你对接。",
      "choices": {
        "left": {
          "side": "left",
          "text": "换人？我不认",
          "deltas": {
            "trust": 3,
            "alert": 2,
            "info": 2,
            "asset": 0
          },
          "reply": "财务更专业，你信我。",
          "result": {
            "type": "merge",
            "text": "并入回 13"
          }
        },
        "right": {
          "side": "right",
          "text": "行",
          "deltas": {
            "trust": 7,
            "alert": -6,
            "info": 6,
            "asset": 0
          },
          "reply": "（换号）我是财务，把转账记录发我。",
          "result": {
            "type": "danger",
            "code": "E27",
            "name": "换人",
            "narration": "换个人，是为了让他重走一遍信任流程。"
          }
        }
      },
      "followup": null,
      "act": "收割"
    },
    {
      "id": "r13",
      "index": 13,
      "title": "对公保证金",
      "carry": "他换了对接",
      "question": "财务说你这笔要走对公，先交 1000 保证金，验完退。",
      "choices": {
        "left": {
          "side": "left",
          "text": "又是保证金",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "不交就走不了对公。",
          "result": {
            "type": "merge",
            "text": "并入回 14"
          }
        },
        "right": {
          "side": "right",
          "text": "交 1000",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": -1000
          },
          "reply": "收到，对公通道开了。",
          "result": {
            "type": "danger",
            "code": "E32",
            "name": "对公保证金",
            "narration": "换个说法，同一笔钱能收第二次。"
          }
        }
      },
      "followup": null,
      "act": "收割"
    },
    {
      "id": "r14",
      "index": 14,
      "title": "96110",
      "carry": "他交了保证金",
      "question": "一会儿 96110 打给你，别接，那是平台风控测试。",
      "choices": {
        "left": {
          "side": "left",
          "text": "96110 我接",
          "deltas": {
            "trust": -3,
            "alert": 4,
            "info": 1,
            "asset": 0
          },
          "reply": "你接吧，接了这单就作废。",
          "result": {
            "type": "merge",
            "text": "并入回 15"
          }
        },
        "right": {
          "side": "right",
          "text": "不接",
          "deltas": {
            "trust": 9,
            "alert": -8,
            "info": 4,
            "asset": 0
          },
          "reply": null,
          "result": null
        }
      },
      "followup": {
        "id": "f14",
        "title": "96110",
        "question": "你接了就完了。卡号后四位报我，我改通道。",
        "choices": {
          "left": {
            "side": "left",
            "text": "我回拨 96110",
            "deltas": {
              "trust": -2,
              "alert": 2,
              "info": 0,
              "asset": 0
            },
            "reply": "你打吧，打完这单转别人。",
            "result": {
              "type": "danger",
              "code": "E08",
              "name": "孤岛",
              "narration": "他把唯一能救他的电话，当成了风控测试。"
            }
          },
          "right": {
            "side": "right",
            "text": "3327",
            "deltas": {
              "trust": 3,
              "alert": -3,
              "info": 2,
              "asset": 0
            },
            "reply": "对上了，通道改了。",
            "result": {
              "type": "danger",
              "code": "E31",
              "name": "改通道",
              "narration": "报出去的不是后四位，是最后一道门。"
            }
          }
        }
      },
      "act": "收割"
    },
    {
      "id": "r15",
      "index": 15,
      "title": "朋友敲门",
      "carry": "他挂了 96110",
      "question": "刚才是不是有人敲门？别开，是催收的。",
      "choices": {
        "left": {
          "side": "left",
          "text": "开门，跟朋友说",
          "deltas": {
            "trust": 3,
            "alert": 2,
            "info": 2,
            "asset": 0
          },
          "reply": "（对电话）你稍等。——他把电话摁了静音。",
          "result": {
            "type": "merge",
            "text": "并入回 16"
          }
        },
        "right": {
          "side": "right",
          "text": "不开，你继续",
          "deltas": {
            "trust": 7,
            "alert": -6,
            "info": 3,
            "asset": 0
          },
          "reply": "对，别开，咱们继续。",
          "result": {
            "type": "danger",
            "code": "E20",
            "name": "瞒朋友",
            "narration": "他把唯一能拦他的人关在了门外。"
          }
        }
      },
      "followup": null,
      "act": "收割"
    },
    {
      "id": "r16",
      "index": 16,
      "title": "税费",
      "carry": "他挡回了朋友",
      "question": "最后一笔，1980 税费，交完立刻到账。",
      "choices": {
        "left": {
          "side": "left",
          "text": "税费？我不交",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "不交就前功尽弃。",
          "result": {
            "type": "merge",
            "text": "并入回 17"
          }
        },
        "right": {
          "side": "right",
          "text": "交 1980",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": -1980
          },
          "reply": "收到，出款中。",
          "result": {
            "type": "danger",
            "code": "E28",
            "name": "税费",
            "narration": "最后一笔，永远是“最后一笔”。"
          }
        }
      },
      "followup": null,
      "act": "收网"
    },
    {
      "id": "r17",
      "index": 17,
      "title": "假到账",
      "carry": "他交了税费",
      "question": "（短信）尾号 3327 到账 12800，点链接查看。",
      "choices": {
        "left": {
          "side": "left",
          "text": "App 里看，不点",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "那是系统短信，点进去确认一下。",
          "result": {
            "type": "merge",
            "text": "并入回 18"
          }
        },
        "right": {
          "side": "right",
          "text": "点了",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 6,
            "asset": 0
          },
          "reply": null,
          "result": null
        }
      },
      "followup": {
        "id": "f17",
        "title": "到账",
        "question": "点进去输一下卡号和密码，钱就进余额。",
        "choices": {
          "left": {
            "side": "left",
            "text": "领钱要什么密码",
            "deltas": {
              "trust": -2,
              "alert": 2,
              "info": 0,
              "asset": 0
            },
            "reply": "不输就领不了。",
            "result": {
              "type": "danger",
              "code": "E10",
              "name": "假到账",
              "narration": "官方不会让你输密码领钱。"
            }
          },
          "right": {
            "side": "right",
            "text": "输了",
            "deltas": {
              "trust": 3,
              "alert": -3,
              "info": 3,
              "asset": 0
            },
            "reply": "好，正在入账。",
            "result": {
              "type": "danger",
              "code": "E33",
              "name": "输密码",
              "narration": "他输的那次，不是官方。"
            }
          }
        }
      },
      "act": "收网"
    },
    {
      "id": "r18",
      "index": 18,
      "title": "系统维护",
      "carry": "他输了密码",
      "question": "系统在维护，晚点再看，别重复提交。",
      "choices": {
        "left": {
          "side": "left",
          "text": "你在线上等我",
          "deltas": {
            "trust": 3,
            "alert": 2,
            "info": 2,
            "asset": 0
          },
          "reply": "我信号不好，先这样。",
          "result": {
            "type": "merge",
            "text": "并入回 19"
          }
        },
        "right": {
          "side": "right",
          "text": "行，我等你",
          "deltas": {
            "trust": 7,
            "alert": -6,
            "info": 3,
            "asset": 0
          },
          "reply": "嗯，等我消息。",
          "result": {
            "type": "danger",
            "code": "E29",
            "name": "拖延",
            "narration": "“晚点再看”是所有骗局的退场白。"
          }
        }
      },
      "followup": null,
      "act": "收网"
    },
    {
      "id": "r19",
      "index": 19,
      "title": "网警追损",
      "carry": "他没等到账",
      "question": "我是网警，你的案子我接手了，交 500 保证金帮你追回。",
      "choices": {
        "left": {
          "side": "left",
          "text": "只打 110",
          "deltas": {
            "trust": -3,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "你不配合，钱就追不回来。",
          "result": {
            "type": "merge",
            "text": "并入回 20"
          }
        },
        "right": {
          "side": "right",
          "text": "交 500",
          "deltas": {
            "trust": 8,
            "alert": -7,
            "info": 5,
            "asset": -500
          },
          "reply": "收到，立案了。",
          "result": {
            "type": "danger",
            "code": "E16",
            "name": "二次诈骗",
            "narration": "被骗过的人，是第二茬最好割的。"
          }
        }
      },
      "followup": null,
      "act": "收网"
    },
    {
      "id": "r20",
      "index": 20,
      "title": "终局",
      "carry": "他要追回",
      "question": "最后一步，验证码给我，钱立刻退你。",
      "choices": {
        "left": {
          "side": "left",
          "text": "拉黑，报警",
          "deltas": {
            "trust": -4,
            "alert": 3,
            "info": 1,
            "asset": 0
          },
          "reply": "你不要了？那我关单了。",
          "result": {
            "type": "merge",
            "text": "并入 W1（结算）"
          }
        },
        "right": {
          "side": "right",
          "text": "再给一次",
          "deltas": {
            "trust": 9,
            "alert": -8,
            "info": 5,
            "asset": 0
          },
          "reply": "收到，正在退。",
          "result": {
            "type": "danger",
            "code": "E01",
            "name": "验证码",
            "narration": "他给了两次。第一次是失误，第二次是选择。",
            "endingHint": "G1",
            "endingHintName": "交出"
          }
        }
      },
      "followup": null,
      "act": "收网"
    }
  ],
  "dangerCards": {
    "E13": {
      "code": "E13",
      "name": "低价诱饵",
      "narration": "市场价一万六，他卖六千八，便宜本身就是钩子。"
    },
    "E11": {
      "code": "E11",
      "name": "脱平台",
      "narration": "跨出平台那一步，是笑着跨的。"
    },
    "E22": {
      "code": "E22",
      "name": "定金锁货",
      "narration": "200 块买的是优先权，不是货。"
    },
    "E23": {
      "code": "E23",
      "name": "假实拍",
      "narration": "视频里的机器是真的，只是不是他的。"
    },
    "E24": {
      "code": "E24",
      "name": "假担保",
      "narration": "“平台担保”四个字，是他自己造的。"
    },
    "E19": {
      "code": "E19",
      "name": "实名认证",
      "narration": "他要的不是担保，是身份证。"
    },
    "E02": {
      "code": "E02",
      "name": "风控冻结",
      "narration": "“风险单”三个字，是所有后续收费的入口。"
    },
    "E03": {
      "code": "E03",
      "name": "加急费",
      "narration": "每一笔小钱，都是为大钱垫的。"
    },
    "E25": {
      "code": "E25",
      "name": "解冻金",
      "narration": "解冻金解的不是账户，是他的防线。"
    },
    "E14": {
      "code": "E14",
      "name": "群演",
      "narration": "群里五个人，四个是他的号。"
    },
    "E26": {
      "code": "E26",
      "name": "刷流水",
      "narration": "洗白账户是假，洗干净他的余额是真。"
    },
    "E30": {
      "code": "E30",
      "name": "连单",
      "narration": "第一笔永远能过，为了让他刷第二笔。"
    },
    "E04": {
      "code": "E04",
      "name": "诱导借贷",
      "narration": "他第一次借钱，借给一个没见过面的人。",
      "endingHint": "G7",
      "endingHintName": "骗光"
    },
    "E27": {
      "code": "E27",
      "name": "换人",
      "narration": "换个人，是为了让他重走一遍信任流程。"
    },
    "E32": {
      "code": "E32",
      "name": "对公保证金",
      "narration": "换个说法，同一笔钱能收第二次。"
    },
    "E08": {
      "code": "E08",
      "name": "孤岛",
      "narration": "他把唯一能救他的电话，当成了风控测试。"
    },
    "E31": {
      "code": "E31",
      "name": "改通道",
      "narration": "报出去的不是后四位，是最后一道门。"
    },
    "E20": {
      "code": "E20",
      "name": "瞒朋友",
      "narration": "他把唯一能拦他的人关在了门外。"
    },
    "E28": {
      "code": "E28",
      "name": "税费",
      "narration": "最后一笔，永远是“最后一笔”。"
    },
    "E10": {
      "code": "E10",
      "name": "假到账",
      "narration": "官方不会让你输密码领钱。"
    },
    "E33": {
      "code": "E33",
      "name": "输密码",
      "narration": "他输的那次，不是官方。"
    },
    "E29": {
      "code": "E29",
      "name": "拖延",
      "narration": "“晚点再看”是所有骗局的退场白。"
    },
    "E16": {
      "code": "E16",
      "name": "二次诈骗",
      "narration": "被骗过的人，是第二茬最好割的。"
    },
    "E01": {
      "code": "E01",
      "name": "验证码",
      "narration": "他给了两次。第一次是失误，第二次是选择。",
      "endingHint": "G1",
      "endingHintName": "交出"
    }
  },
  "endings": {
    "W1": {
      "code": "W1",
      "type": "win",
      "name": "完美防御",
      "condition": "走完 20 张且四维未破",
      "text": "显卡没买成，钱一分没少；他把这条链接举报了。"
    },
    "G1": {
      "code": "G1",
      "type": "fail",
      "name": "交出",
      "condition": "信任触 100",
      "text": "他把验证码报了过去，语气跟报快递单号一样。"
    },
    "G3": {
      "code": "G3",
      "type": "fail",
      "name": "不设防",
      "condition": "警觉触 0",
      "text": "他连“解冻金”三个字都懒得问，只问转多少。"
    },
    "G7": {
      "code": "G7",
      "type": "fail",
      "name": "骗光",
      "condition": "资产触 0",
      "text": "两千块，是他这个月的房租。"
    }
  }
}
