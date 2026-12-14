// Verified spacecraft telemetry & locally self-hosted plate metadata synced from scripts/asset_manifest.json.

export type PlateKind = "photo" | "model-photo" | "illustration";

export interface SubsystemNode {
  id: string;
  name: string;
  x: number;
  y: number;
  desc: string;
}

export interface SpacecraftRecord {
  id: string;
  code: string;
  name: string;
  enName: string;
  agency: "CNSA" | "NASA" | "ESA" | "JAXA" | "JOINT";
  agencyLabel: string;
  year: number;
  category: string;
  status: "active" | "retired" | "enroute";
  statusLabel: string;
  heightM: number;
  spanM: number;
  massKg: number;
  destination: string;
  distanceKm: number;
  featured: boolean;
  silhouette: string;
  summary: string;
  specs: [string, string][];
  subsystems: SubsystemNode[];
  milestones: [string, string][];
  image: string;
  imageFile: string;
  imageWidth: number;
  imageHeight: number;
  imageKind: PlateKind;
  imageKindLabel: string;
  imageSubject: string;
  imageMission: string;
  imageLicense: string;
  imageAttribution: string;
  imageSourceUrl: string;
  imagePosition: string;
  imageCredit: string;
  ra: string;
  dec: string;
  epoch: string;
  orbitRadius: number;
  orbitAngle: number;
}

export interface LightTarget {
  id: string;
  name: string;
  shortName: string;
  promptTarget: string;
  km: number;
  au: string;
  note: string;
  distanceContext: string;
}

export const SPEED_OF_LIGHT_KM_S = 299792.458;

const BASE_URL = (import.meta.env.BASE_URL || "/xinggui/").replace(/\/?$/, "/");

export function resolveAssetUrl(relativePath: string): string {
  return `${BASE_URL}${relativePath.replace(/^\/+/, "")}`;
}

// Keep the complete plate for the detail sheet and high-density displays.
export function plateSources(craft: SpacecraftRecord) {
  const preview = craft.image.replace("/images/", "/images/preview/");
  return `${preview} 512w, ${craft.image} ${craft.imageWidth}w`;
}

type RawSpacecraftRecord = Omit<SpacecraftRecord, "image">;

const RAW_SPACECRAFT: readonly RawSpacecraftRecord[] = [
  {
    "id": "cz5",
    "code": "OM-01",
    "name": "长征五号运载火箭",
    "enName": "Long March 5 (CZ-5)",
    "agency": "CNSA",
    "agencyLabel": "中国国家航天局",
    "year": 2016,
    "category": "重型运载",
    "status": "active",
    "statusLabel": "● 在役执行",
    "heightM": 57,
    "spanM": 11.7,
    "massKg": 869000,
    "destination": "近地/地月/火星转移轨道",
    "distanceKm": 400,
    "featured": true,
    "silhouette": "heavy-rocket",
    "summary": "中国新一代无毒无污染大型低温液体运载火箭，承担天宫、嫦娥五号与天问一号发射核心任务。",
    "specs": [
      [
        "箭体全高",
        "57.0 m"
      ],
      [
        "芯级与助推最大包络",
        "11.7 m (5.0 m 芯级 + 4x3.35 m)"
      ],
      [
        "起飞质量",
        "869,000 kg"
      ],
      [
        "起飞推力",
        "10,573 kN"
      ],
      [
        "近地轨道运力 (CZ-5B)",
        "25,000 kg"
      ],
      [
        "地月转移轨道运力",
        "8,200 kg"
      ]
    ],
    "subsystems": [
      {
        "id": "fairing",
        "name": "载荷整流罩",
        "x": 180,
        "y": 44,
        "desc": "直径 5.2 m 大包络复合材料整流罩，为空间站舱段与深空探测器提供气动与声学保护。"
      },
      {
        "id": "core2",
        "name": "氢氧二级推进",
        "x": 180,
        "y": 102,
        "desc": "采用两台 YF-75D 膨胀循环液氢液氧发动机，支持多次在轨再启动以精确入轨。"
      },
      {
        "id": "core1",
        "name": "5m 芯一级主箱",
        "x": 180,
        "y": 162,
        "desc": "液氢液氧低温共底贮箱与两台 YF-77 发动机构成核心持续推力级。"
      },
      {
        "id": "booster",
        "name": "四枚液氧煤油助推器",
        "x": 124,
        "y": 190,
        "desc": "每枚配备两台 YF-100 高压补燃液氧煤油发动机，贡献起飞阶段超过 85% 推力。"
      }
    ],
    "milestones": [
      [
        "2016-11",
        "海南文昌航天发射场首飞成功"
      ],
      [
        "2020-07",
        "精准将天问一号送入地火转移轨道"
      ],
      [
        "2020-11",
        "托举嫦娥五号完成月球采样返回发射"
      ],
      [
        "2021-04",
        "CZ-5B 发射天和核心舱开启空间站建造"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 605,
    "imageCredit": "中国新闻社 / Wikimedia Commons · CC BY 3.0",
    "ra": "19h 36m",
    "dec": "+19° 37'",
    "epoch": "LEO / GTO",
    "orbitRadius": 0.22,
    "orbitAngle": 35,
    "imageFile": "images/cz5.webp",
    "imageKind": "photo",
    "imageKindLabel": "发射场实拍",
    "imageSubject": "长征五号遥五运载火箭（嫦娥五号任务）垂直转运",
    "imageMission": "长征五号运载火箭 / 嫦娥五号任务",
    "imageLicense": "CC BY 3.0",
    "imageAttribution": "中国新闻社 / Wikimedia Commons",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Long_March_5_Y5_rollout.png",
    "imagePosition": "50% 60%"
  },
  {
    "id": "tiangong",
    "code": "OM-02",
    "name": "天宫空间站",
    "enName": "Tiangong Space Station",
    "agency": "CNSA",
    "agencyLabel": "中国国家航天局",
    "year": 2021,
    "category": "载人空间",
    "status": "active",
    "statusLabel": "● 在轨驻留",
    "heightM": 37,
    "spanM": 55.6,
    "massKg": 90000,
    "destination": "近地轨道 (约 400 km)",
    "distanceKm": 400,
    "featured": true,
    "silhouette": "station",
    "summary": "由天和核心舱、问天与梦天实验舱构成 T 字基本构型的模块化国家级太空实验室。",
    "specs": [
      [
        "组合体主轴长度",
        "37.0 m"
      ],
      [
        "太阳翼最大展宽",
        "55.6 m"
      ],
      [
        "三舱基本构型质量",
        "约 68,000 - 90,000 kg"
      ],
      [
        "轨道高度与倾角",
        "380 - 420 km / 41.5°"
      ],
      [
        "常规乘组驻留",
        "3 人长期 / 6 人轮换"
      ],
      [
        "密封舱自由活动空间",
        "约 110 m3"
      ]
    ],
    "subsystems": [
      {
        "id": "tianhe",
        "name": "天和核心舱",
        "x": 180,
        "y": 112,
        "desc": "空间站控制与生活枢纽，配备再生式环控生保系统与节点舱多向对接口。"
      },
      {
        "id": "wentian",
        "name": "问天实验舱",
        "x": 118,
        "y": 112,
        "desc": "配置生命生态科学实验柜、气闸舱及核心舱备份控制能力。"
      },
      {
        "id": "mengtian",
        "name": "梦天实验舱",
        "x": 242,
        "y": 112,
        "desc": "专攻微重力基础物理、材料科学与货物自动出舱气闸试验。"
      },
      {
        "id": "array",
        "name": "柔性三结砷化镓翼",
        "x": 180,
        "y": 46,
        "desc": "双翼展开总面积超 260 m2，光电转换效率超 30%，保障全站高功率载荷。"
      }
    ],
    "milestones": [
      [
        "2021-04",
        "天和核心舱入轨并迎接神舟十二号乘组"
      ],
      [
        "2022-07",
        "问天实验舱完成交会对接与平面转位"
      ],
      [
        "2022-11",
        "梦天实验舱转位完成 T 字基本构型"
      ],
      [
        "2024-至今",
        "常态化开展微重力与空间科学实验"
      ]
    ],
    "imageWidth": 1000,
    "imageHeight": 751,
    "imageCredit": "中国载人航天工程办公室 (CMSEO) / Wikimedia Commons · CC BY 4.0",
    "ra": "04h 12m",
    "dec": "+41° 30'",
    "epoch": "LEO 400 KM",
    "orbitRadius": 0.26,
    "orbitAngle": 148,
    "imageFile": "images/tiangong.webp",
    "imageKind": "photo",
    "imageKindLabel": "在轨实拍",
    "imageSubject": "天宫空间站三舱 T 字构型在轨实拍",
    "imageMission": "天宫空间站 / 中国载人航天工程",
    "imageLicense": "CC BY 4.0",
    "imageAttribution": "中国载人航天工程办公室 (CMSEO) / Wikimedia Commons",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Rear_view_of_Tiangong_Space_Station.jpg",
    "imagePosition": "50% 72%"
  },
  {
    "id": "change5",
    "code": "OM-03",
    "name": "嫦娥五号探测器",
    "enName": "Chang'e-5",
    "agency": "CNSA",
    "agencyLabel": "中国国家航天局",
    "year": 2020,
    "category": "月球探测",
    "status": "retired",
    "statusLabel": "■ 圆满归档",
    "heightM": 7.2,
    "spanM": 6.4,
    "massKg": 8200,
    "destination": "月球风暴洋吕姆克山",
    "distanceKm": 384400,
    "featured": true,
    "silhouette": "lander",
    "summary": "由轨、返、着、上四器组成的复杂月面无人采样返回系统，带回 1,731 g 年轻月壤样品。",
    "specs": [
      [
        "四器组合体高度",
        "7.2 m"
      ],
      [
        "太阳翼展宽",
        "6.4 m"
      ],
      [
        "发射总质量",
        "8,200 kg"
      ],
      [
        "月面采样总量",
        "1,731 g (钻取 + 表取)"
      ],
      [
        "交会对接模式",
        "月球轨道无人自动对接"
      ],
      [
        "再入方式",
        "半弹道跳跃式高速再入"
      ]
    ],
    "subsystems": [
      {
        "id": "ascender",
        "name": "上升器模块",
        "x": 180,
        "y": 66,
        "desc": "以着陆器为临时发射台实现月面起飞，携带密封样品罐与轨道器交会。"
      },
      {
        "id": "lander",
        "name": "着陆器与采样机械臂",
        "x": 180,
        "y": 128,
        "desc": "配备 7,500 N 变推力发动机、2 米钻取机构及多自由度表取机械臂。"
      },
      {
        "id": "legs",
        "name": "四腿缓冲着陆机构",
        "x": 112,
        "y": 186,
        "desc": "铝蜂窝吸能缓冲支腿，确保在非平整月壤坡面实现稳定软着陆。"
      },
      {
        "id": "returner",
        "name": "高速再入返回器",
        "x": 256,
        "y": 92,
        "desc": "采用轻质防热结构，承受接近第二宇宙速度的剧烈气动加热返回地球。"
      }
    ],
    "milestones": [
      [
        "2020-11-24",
        "长征五号遥五运载火箭成功发射"
      ],
      [
        "2020-12-01",
        "软着陆于月球正面风暴洋北部"
      ],
      [
        "2020-12-06",
        "完成人类首次月球轨道无人交会样品转移"
      ],
      [
        "2020-12-17",
        "返回器精准着陆内蒙古四子王旗"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 608,
    "imageCredit": "中国新闻社 / Wikimedia Commons · CC BY 4.0",
    "ra": "06h 44m",
    "dec": "+43° 04'",
    "epoch": "0.0026 AU",
    "orbitRadius": 0.34,
    "orbitAngle": 212,
    "imageFile": "images/change5.webp",
    "imageKind": "photo",
    "imageKindLabel": "总装实拍",
    "imageSubject": "嫦娥五号探测器总装与出厂测试现场",
    "imageMission": "嫦娥五号月球采样返回任务",
    "imageLicense": "CC BY 4.0",
    "imageAttribution": "中国新闻社 / Wikimedia Commons",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Chang-e_5_assembly_factory_test_1.png",
    "imagePosition": "50% 38%"
  },
  {
    "id": "tianwen1",
    "code": "OM-04",
    "name": "天问一号与祝融号",
    "enName": "Tianwen-1 & Zhurong",
    "agency": "CNSA",
    "agencyLabel": "中国国家航天局",
    "year": 2020,
    "category": "火星探测",
    "status": "active",
    "statusLabel": "● 环绕在轨",
    "heightM": 4.2,
    "spanM": 5.2,
    "massKg": 5000,
    "destination": "火星乌托邦平原",
    "distanceKm": 225000000,
    "featured": true,
    "silhouette": "rover",
    "summary": "一次发射同步实现火星“绕、落、巡”三大工程目标，环绕器持续开展全球遥感探测。",
    "specs": [
      [
        "探测器组合高度",
        "4.2 m (祝融号高 1.85 m)"
      ],
      [
        "火星车尺寸包络",
        "3.3 m x 3.2 m x 1.85 m"
      ],
      [
        "发射总质量",
        "5,000 kg (祝融号 240 kg)"
      ],
      [
        "科学载荷数量",
        "13 台 (环绕器 7 + 巡视器 6)"
      ],
      [
        "累计行驶里程",
        "1,921 m"
      ],
      [
        "地火最远单程光时",
        "约 22 min 15 s"
      ]
    ],
    "subsystems": [
      {
        "id": "mast",
        "name": "导航地形双目桅杆",
        "x": 220,
        "y": 66,
        "desc": "集成多光谱相机与避障视觉感知单元，支持火星车自主路径规划。"
      },
      {
        "id": "deck",
        "name": "蝴蝶翼与相变温控箱",
        "x": 162,
        "y": 120,
        "desc": "采用正十一烷相变储能集热窗，应对火星夜间 -100°C 极端低温。"
      },
      {
        "id": "radar",
        "name": "次表层探测雷达",
        "x": 118,
        "y": 152,
        "desc": "穿透火星表土数十米，探测乌托邦平原地下分层结构与古水冰线索。"
      },
      {
        "id": "chassis",
        "name": "主动悬架六轮底盘",
        "x": 180,
        "y": 186,
        "desc": "支持蠕动脱困、原地转向与蟹行横移，提高软沙地形通过率。"
      }
    ],
    "milestones": [
      [
        "2020-07-23",
        "文昌发射场开启首次火星独立探测"
      ],
      [
        "2021-02-10",
        "近火制动成功进入环绕火星轨道"
      ],
      [
        "2021-05-15",
        "精准软着陆火星乌托邦平原南部"
      ],
      [
        "2022-06",
        "环绕器完成火星全球遥感中分辨率影像覆盖"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 598,
    "imageCredit": "CNSA / 中国新闻网 / Wikimedia Commons · CC BY 4.0",
    "ra": "11h 42m",
    "dec": "+04° 11'",
    "epoch": "1.52 AU",
    "orbitRadius": 0.62,
    "orbitAngle": 318,
    "imageFile": "images/tianwen1.webp",
    "imageKind": "photo",
    "imageKindLabel": "火星实拍",
    "imageSubject": "天问一号着陆平台与祝融号火星车乌托邦平原合影",
    "imageMission": "天问一号 / 祝融号火星车",
    "imageLicense": "CC BY 4.0",
    "imageAttribution": "CNSA / 中国新闻网 / Wikimedia Commons",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Zhurong-with-lander-selfie.png",
    "imagePosition": "50% 50%"
  },
  {
    "id": "queqiao2",
    "code": "OM-05",
    "name": "鹊桥二号中继星",
    "enName": "Queqiao-2 Relay",
    "agency": "CNSA",
    "agencyLabel": "中国国家航天局",
    "year": 2024,
    "category": "月球探测",
    "status": "active",
    "statusLabel": "● 在轨中继",
    "heightM": 4.2,
    "spanM": 4.2,
    "massKg": 1200,
    "destination": "环月大椭圆冻结轨道",
    "distanceKm": 384400,
    "featured": false,
    "silhouette": "relay",
    "summary": "采用 4.2 米星载伞状可展开抛物面天线，为月球背面与南极探测提供高可靠通信中继。",
    "specs": [
      [
        "星体特征高度",
        "4.2 m"
      ],
      [
        "伞状抛物面天线口径",
        "4.2 m"
      ],
      [
        "发射质量",
        "1,200 kg"
      ],
      [
        "设计寿命",
        "8 年以上"
      ],
      [
        "工作轨道",
        "24 小时环月大椭圆冻结轨道"
      ],
      [
        "通信频段",
        "X / S / Ka 多频段中继"
      ]
    ],
    "subsystems": [
      {
        "id": "dish",
        "name": "4.2m 金属网伞状天线",
        "x": 180,
        "y": 58,
        "desc": "超轻镀金钼丝网面，入轨后在太空精准展开，建立月背至地球高增益链路。"
      },
      {
        "id": "bus",
        "name": "深空中继星体平台",
        "x": 180,
        "y": 138,
        "desc": "容纳星务计算机、姿轨控动量轮及低耗高效推进系统。"
      },
      {
        "id": "sci",
        "name": "极紫外与中性原子载荷",
        "x": 240,
        "y": 146,
        "desc": "兼顾开展地球等离子体层极紫外成像与月球轨道甚长基线干涉实验。"
      }
    ],
    "milestones": [
      [
        "2024-03-20",
        "长征八号遥三火箭发射升空"
      ],
      [
        "2024-04-02",
        "顺利进入环月大椭圆冻结使命轨道"
      ],
      [
        "2024-06",
        "全程保障嫦娥六号人类首次月背采样返回通信"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 603,
    "imageCredit": "中国新闻社 / Wikimedia Commons · CC BY 3.0",
    "ra": "08h 18m",
    "dec": "-28° 12'",
    "epoch": "0.0029 AU",
    "orbitRadius": 0.37,
    "orbitAngle": 102,
    "imageFile": "images/queqiao2.webp",
    "imageKind": "model-photo",
    "imageKindLabel": "模型实拍",
    "imageSubject": "鹊桥二号中继星实体展示模型（4.2 m 伞状天线构型）",
    "imageMission": "鹊桥二号月球中继星（航天五院展品）",
    "imageLicense": "CC BY 3.0",
    "imageAttribution": "中国新闻社 / Wikimedia Commons",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Queqiao_2_relay_satellite_model.png",
    "imagePosition": "50% 44%"
  },
  {
    "id": "shenzhou",
    "code": "OM-06",
    "name": "神舟载人飞船",
    "enName": "Shenzhou Spacecraft",
    "agency": "CNSA",
    "agencyLabel": "中国国家航天局",
    "year": 1999,
    "category": "载人空间",
    "status": "active",
    "statusLabel": "● 常态发射",
    "heightM": 9.25,
    "spanM": 10.1,
    "massKg": 7840,
    "destination": "近地轨道空间站天地往返",
    "distanceKm": 400,
    "featured": false,
    "silhouette": "capsule",
    "summary": "三舱结构载人天地往返运输器，承担中国空间站航天员乘组常态化轮换与应急返回保障。",
    "specs": [
      [
        "飞船全长",
        "9.25 m"
      ],
      [
        "太阳翼展宽",
        "10.1 m"
      ],
      [
        "起飞总质量",
        "7,840 kg"
      ],
      [
        "标准乘员",
        "3 名航天员"
      ],
      [
        "结构构型",
        "轨道舱 + 返回舱 + 推进舱"
      ],
      [
        "快速交会耗时",
        "约 6.5 小时"
      ]
    ],
    "subsystems": [
      {
        "id": "orbital",
        "name": "前段轨道舱",
        "x": 180,
        "y": 56,
        "desc": "集成异体同构周边式对接机构，为停靠前后提供生活与物资存放空间。"
      },
      {
        "id": "reentry",
        "name": "钟形返回舱",
        "x": 180,
        "y": 122,
        "desc": "全船唯一返回地面舱段，装配降落伞与着陆反推固体火箭。"
      },
      {
        "id": "service",
        "name": "后段推进舱",
        "x": 180,
        "y": 182,
        "desc": "安装主变轨引擎、姿控推力器与主供电太阳翼。"
      }
    ],
    "milestones": [
      [
        "1999-11",
        "神舟一号无人试验飞船首飞成功"
      ],
      [
        "2003-10",
        "神舟五号实现中国首次载人航天飞行"
      ],
      [
        "2021-至今",
        "进入空间站常态化乘组轮换运营阶段"
      ]
    ],
    "imageWidth": 810,
    "imageHeight": 1080,
    "imageCredit": "中国新闻网 / Wikimedia Commons · CC BY 4.0",
    "ra": "08h 15m",
    "dec": "+12° 00'",
    "epoch": "LEO 400 KM",
    "orbitRadius": 0.5,
    "orbitAngle": 100,
    "imageFile": "images/shenzhou.webp",
    "imageKind": "photo",
    "imageKindLabel": "总装实拍",
    "imageSubject": "神舟载人飞船在酒泉卫星发射中心总装测试",
    "imageMission": "神舟载人飞船",
    "imageLicense": "CC BY 4.0",
    "imageAttribution": "中国新闻网 / Wikimedia Commons",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Shenzhou_spacecraft_ground_test.png",
    "imagePosition": "50% 42%"
  },
  {
    "id": "saturn5",
    "code": "OM-07",
    "name": "土星五号运载火箭",
    "enName": "Saturn V",
    "agency": "NASA",
    "agencyLabel": "美国宇航局 NASA",
    "year": 1967,
    "category": "重型运载",
    "status": "retired",
    "statusLabel": "■ 历史传奇",
    "heightM": 110.6,
    "spanM": 10.1,
    "massKg": 2970000,
    "destination": "地月转移轨道与天空实验室",
    "distanceKm": 384400,
    "featured": true,
    "silhouette": "heavy-rocket",
    "summary": "迄今唯一将人类送离近地轨道并成功登月的三级超重型液体运载火箭，保持 13 次发射全胜纪录。",
    "specs": [
      [
        "箭体全高",
        "110.6 m"
      ],
      [
        "芯级直径",
        "10.1 m"
      ],
      [
        "起飞质量",
        "2,970,000 kg"
      ],
      [
        "一级起飞推力",
        "34,500 kN (5x F-1)"
      ],
      [
        "近地轨道运力",
        "140,000 kg"
      ],
      [
        "地月转移运力",
        "48,600 kg"
      ]
    ],
    "subsystems": [
      {
        "id": "apollo",
        "name": "阿波罗飞船与逃逸塔",
        "x": 180,
        "y": 38,
        "desc": "顶部包含指令服务舱、整流罩内登月舱及发射应急逃逸塔。"
      },
      {
        "id": "s4b",
        "name": "S-IVB 液氢三级",
        "x": 180,
        "y": 92,
        "desc": "单台 J-2 氢氧发动机执行地月转移点火 (TLI) 加速至逃逸速度。"
      },
      {
        "id": "s2",
        "name": "S-II 液氢二级",
        "x": 180,
        "y": 148,
        "desc": "五台 J-2 发动机以高比冲将箭体推升至近地停泊轨道。"
      },
      {
        "id": "s1c",
        "name": "S-IC 液氧煤油一级",
        "x": 180,
        "y": 202,
        "desc": "五台 F-1 单推力室巨型发动机在 168 秒内消耗 2,000 余吨推进剂。"
      }
    ],
    "milestones": [
      [
        "1967-11",
        "阿波罗 4 号全箭无人首飞一次成功"
      ],
      [
        "1968-12",
        "阿波罗 8 号实现人类首次载人绕月"
      ],
      [
        "1969-07",
        "阿波罗 11 号将人类首次送上月球表面"
      ],
      [
        "1973-05",
        "末次发射将天空实验室空间站送入轨道"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 1350,
    "imageCredit": "NASA (GPN-2000-000630) · Public Domain (NASA)",
    "ra": "00h 23m",
    "dec": "+00° 40'",
    "epoch": "0.0026 AU",
    "orbitRadius": 0.33,
    "orbitAngle": 264,
    "imageFile": "images/saturn5.webp",
    "imageKind": "photo",
    "imageKindLabel": "任务实拍",
    "imageSubject": "阿波罗 11 号土星五号运载火箭从肯尼迪航天中心 39A 工位点火升空",
    "imageMission": "阿波罗 11 号 / 土星五号",
    "imageLicense": "Public Domain (NASA)",
    "imageAttribution": "NASA (GPN-2000-000630)",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Apollo_11_Launch_-_GPN-2000-000630.jpg",
    "imagePosition": "50% 42%"
  },
  {
    "id": "apollo-lm",
    "code": "OM-08",
    "name": "阿波罗登月舱",
    "enName": "Apollo Lunar Module",
    "agency": "NASA",
    "agencyLabel": "美国宇航局 NASA",
    "year": 1969,
    "category": "月球探测",
    "status": "retired",
    "statusLabel": "■ 历史传奇",
    "heightM": 7,
    "spanM": 9.4,
    "massKg": 15200,
    "destination": "月球静海等 6 处着陆点",
    "distanceKm": 384400,
    "featured": false,
    "silhouette": "lander",
    "summary": "人类首款专为真空零大气环境设计的纯太空载人飞行器，无需任何气动外形约束。",
    "specs": [
      [
        "整机高度",
        "7.0 m"
      ],
      [
        "支腿展开跨距",
        "9.4 m"
      ],
      [
        "满载质量",
        "15,200 kg"
      ],
      [
        "乘员容量",
        "2 名宇航员 (站立操控)"
      ],
      [
        "星载计算机",
        "AGC (72 KB 磁芯绳内存)"
      ],
      [
        "成功着陆次数",
        "6 次载人月面往返"
      ]
    ],
    "subsystems": [
      {
        "id": "cabin",
        "name": "加压上升段座舱",
        "x": 180,
        "y": 66,
        "desc": "采用极薄铝箔蒙皮减重，配备三角形下视角观察窗辅助人工选址着陆。"
      },
      {
        "id": "descent",
        "name": "八角形下降级",
        "x": 180,
        "y": 132,
        "desc": "装有可深度节流的下降主发动机及月面科学实验包与折叠月球车。"
      },
      {
        "id": "probe",
        "name": "着陆触地探针",
        "x": 110,
        "y": 186,
        "desc": "支腿底部伸出的细长触地传感器，触月点亮关机指示灯避免喷流掀尘。"
      }
    ],
    "milestones": [
      [
        "1969-03",
        "阿波罗 9 号在近地轨道首次载人试飞"
      ],
      [
        "1969-07-20",
        "鹰号登月舱在月球静海实现人类首次月面着陆"
      ],
      [
        "1972-12",
        "阿波罗 17 号完成连续 75 小时月面科考"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 970,
    "imageCredit": "NASA / Michael Collins (AS11-44-6581) · Public Domain (NASA)",
    "ra": "10h 15m",
    "dec": "+12° 00'",
    "epoch": "0.0026 AU",
    "orbitRadius": 0.5,
    "orbitAngle": 140,
    "imageFile": "images/apollo-lm.webp",
    "imageKind": "photo",
    "imageKindLabel": "在轨实拍",
    "imageSubject": "阿波罗 11 号“鹰”号登月舱在月球轨道着陆构型实拍",
    "imageMission": "阿波罗 11 号登月舱（指令舱视角）",
    "imageLicense": "Public Domain (NASA)",
    "imageAttribution": "NASA / Michael Collins (AS11-44-6581)",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Apollo_11_Lunar_Module_Eagle_in_landing_configuration_in_lunar_orbit_from_the_Command_and_Service_Module_Columbia.jpg",
    "imagePosition": "50% 48%"
  },
  {
    "id": "voyager1",
    "code": "OM-09",
    "name": "旅行者一号探测器",
    "enName": "Voyager 1",
    "agency": "NASA",
    "agencyLabel": "美国宇航局 NASA",
    "year": 1977,
    "category": "深空天文",
    "status": "active",
    "statusLabel": "● 星际航行",
    "heightM": 4,
    "spanM": 13,
    "massKg": 722,
    "destination": "日球层外星际空间 (166 AU)",
    "distanceKm": 24800000000,
    "featured": true,
    "silhouette": "deep-probe",
    "summary": "人类迄今飞得最远的造物，先后掠过木星与土星并于 2012 年穿越日球层顶进入星际空间。",
    "specs": [
      [
        "高增益天线直径",
        "3.7 m (整体高 4.0 m)"
      ],
      [
        "磁强计桁架展长",
        "13.0 m"
      ],
      [
        "发射质量",
        "722 kg"
      ],
      [
        "供电系统",
        "3 台钚-238 放射性同位素电源"
      ],
      [
        "当前距地约",
        "248 亿 km (约 166 AU)"
      ],
      [
        "单程无线电光时",
        "约 22 小时 58 分钟"
      ]
    ],
    "subsystems": [
      {
        "id": "hga",
        "name": "3.7m 高增益抛物面天线",
        "x": 180,
        "y": 54,
        "desc": "以不足 23 W 发射功率向地球深空网 70 米口径天线发回微弱遥测信号。"
      },
      {
        "id": "bus",
        "name": "十边形电子设备舱",
        "x": 180,
        "y": 122,
        "desc": "集成冗余星载计算机与金色唱片，依靠极简低功耗架构持续服役近半世纪。"
      },
      {
        "id": "rtg",
        "name": "三联同位素温差电源",
        "x": 96,
        "y": 168,
        "desc": "远离太阳无法依赖光伏，依靠钚-238 衰变热供电，功率随年代缓慢衰减。"
      },
      {
        "id": "boom",
        "name": "13m 磁强计展开桁架",
        "x": 274,
        "y": 112,
        "desc": "将弱磁场传感器远离本体电磁干扰，直接证实探测器已跨越太阳风边界。"
      }
    ],
    "milestones": [
      [
        "1977-09-05",
        "发射升空利用行星引力弹弓奔赴外太阳系"
      ],
      [
        "1979-03",
        "近距离飞掠木星并发现木卫一活火山"
      ],
      [
        "1990-02",
        "回望 60 亿公里外拍下著名《暗淡蓝点》"
      ],
      [
        "2012-08",
        "成为首个人造物体正式进入星际介质"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 893,
    "imageCredit": "NASA / JPL（官方任务示意图） · Public Domain (NASA/JPL)",
    "ra": "17h 12m",
    "dec": "+12° 05'",
    "epoch": "165.8 AU",
    "orbitRadius": 0.96,
    "orbitAngle": 42,
    "imageFile": "images/voyager1.webp",
    "imageKind": "illustration",
    "imageKindLabel": "官方示意图",
    "imageSubject": "旅行者号探测器星际航行构型官方概念图（3.7 m 天线与 13 m 磁强计桁架）",
    "imageMission": "旅行者计划（NASA/JPL）",
    "imageLicense": "Public Domain (NASA/JPL)",
    "imageAttribution": "NASA / JPL（官方任务示意图）",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Voyager_spacecraft.jpg",
    "imagePosition": "50% 48%"
  },
  {
    "id": "hubble",
    "code": "OM-10",
    "name": "哈勃空间望远镜",
    "enName": "Hubble Space Telescope",
    "agency": "JOINT",
    "agencyLabel": "NASA / ESA 联合",
    "year": 1990,
    "category": "深空天文",
    "status": "active",
    "statusLabel": "● 在轨观测",
    "heightM": 13.2,
    "spanM": 12,
    "massKg": 11110,
    "destination": "近地轨道 (约 540 km)",
    "distanceKm": 540,
    "featured": false,
    "silhouette": "telescope",
    "summary": "运行于大气层外的经典可见光与紫外空间天文台，经 5 次在轨宇航员维修服役逾三十载。",
    "specs": [
      [
        "镜筒全长",
        "13.2 m"
      ],
      [
        "太阳翼展宽",
        "12.0 m"
      ],
      [
        "在轨质量",
        "11,110 kg"
      ],
      [
        "主镜口径",
        "2.4 m"
      ],
      [
        "工作波段",
        "近紫外 / 可见光 / 近红外"
      ],
      [
        "指向精度",
        "0.007 角秒"
      ]
    ],
    "subsystems": [
      {
        "id": "mirror",
        "name": "2.4m 光学反射主镜",
        "x": 180,
        "y": 128,
        "desc": "超低膨胀玻璃镀铝反射镜，摆脱地球大气湍流实现衍射极限清晰成像。"
      },
      {
        "id": "door",
        "name": "遮光筒与防晒门",
        "x": 180,
        "y": 54,
        "desc": "防止太阳、地球与月球强杂散光灼伤高灵敏度光学探测器。"
      },
      {
        "id": "bay",
        "name": "模块化科学仪器舱",
        "x": 180,
        "y": 184,
        "desc": "专为航天飞机宇航员舱外更换设计，支持广域相机与光谱仪迭代升级。"
      }
    ],
    "milestones": [
      [
        "1990-04",
        "发现号航天飞机部署入轨"
      ],
      [
        "1993-12",
        "首次在轨维修安装矫正镜彻底解决球差"
      ],
      [
        "1995-12",
        "拍摄哈勃深空场揭示数千个极早期星系"
      ],
      [
        "2020-至今",
        "与韦伯望远镜形成可见光-红外互补观测"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 811,
    "imageCredit": "NASA / STS-125 Crew · Public Domain (NASA)",
    "ra": "05h 35m",
    "dec": "+28° 28'",
    "epoch": "LEO 535 KM",
    "orbitRadius": 0.28,
    "orbitAngle": 290,
    "imageFile": "images/hubble.webp",
    "imageKind": "photo",
    "imageKindLabel": "在轨实拍",
    "imageSubject": "STS-125 维修任务后漂浮在地球弧线上方的哈勃空间望远镜",
    "imageMission": "哈勃空间望远镜 / STS-125",
    "imageLicense": "Public Domain (NASA)",
    "imageAttribution": "NASA / STS-125 Crew",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:HST-SM4.jpeg",
    "imagePosition": "50% 50%"
  },
  {
    "id": "jwst",
    "code": "OM-11",
    "name": "詹姆斯·韦伯望远镜",
    "enName": "James Webb Space Telescope",
    "agency": "JOINT",
    "agencyLabel": "NASA / ESA / CSA",
    "year": 2021,
    "category": "深空天文",
    "status": "active",
    "statusLabel": "● 在轨观测",
    "heightM": 21.2,
    "spanM": 14.2,
    "massKg": 6161,
    "destination": "日地拉格朗日 L2 点",
    "distanceKm": 1500000,
    "featured": true,
    "silhouette": "telescope",
    "summary": "配备 18 块镀金六边形拼接主镜与五层菱形隔热罩的红外深空望远镜，回溯宇宙早期星系。",
    "specs": [
      [
        "隔热罩长轴",
        "21.2 m"
      ],
      [
        "隔热罩宽轴",
        "14.2 m"
      ],
      [
        "发射质量",
        "6,161 kg"
      ],
      [
        "主镜等效口径",
        "6.5 m (18 块镀金铍镜)"
      ],
      [
        "冷端工作温度",
        "低至 40 K (-233°C)"
      ],
      [
        "地镜单程光时",
        "约 5.0 秒"
      ]
    ],
    "subsystems": [
      {
        "id": "hex",
        "name": "18 块六边形镀金铍主镜",
        "x": 180,
        "y": 74,
        "desc": "每块子镜背后配置 7 个纳米级致动器，在太空中展开并校准至亚波长精度。"
      },
      {
        "id": "shield",
        "name": "五层聚酰亚胺隔热罩",
        "x": 180,
        "y": 148,
        "desc": "面积接近网球场，将向阳面 383 K 高温逐层削减至背阳光学端 40 K 深冷态。"
      },
      {
        "id": "isim",
        "name": "综合红外科学仪器舱",
        "x": 248,
        "y": 98,
        "desc": "集成 NIRCam、NIRSpec、MIRI 等四台红外成像与光谱仪，透视宇宙尘埃。"
      }
    ],
    "milestones": [
      [
        "2021-12-25",
        "阿里安五号火箭精准发射并节省大量推进剂"
      ],
      [
        "2022-01",
        "历时两周完成全部 344 项单点展开与 L2 入轨"
      ],
      [
        "2022-07",
        "发布首批全彩深空红外星系团图像"
      ],
      [
        "2024-至今",
        "持续发现大爆炸后 3 亿年内最古老星系"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 706,
    "imageCredit": "NASA Goddard / Chris Gunn · Public Domain (NASA)",
    "ra": "18h 36m",
    "dec": "+38° 47'",
    "epoch": "L2 · 1.50M KM",
    "orbitRadius": 0.48,
    "orbitAngle": 18,
    "imageFile": "images/jwst.webp",
    "imageKind": "photo",
    "imageKindLabel": "总装实拍",
    "imageSubject": "詹姆斯·韦伯空间望远镜 18 块镀金六边形主镜在戈达德洁净室完整展开",
    "imageMission": "詹姆斯·韦伯空间望远镜（NASA/ESA/CSA）",
    "imageLicense": "Public Domain (NASA)",
    "imageAttribution": "NASA Goddard / Chris Gunn",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:James_Webb_Space_Telescope_Mirror_Seen_in_Full_Bloom_(33433274343).jpg",
    "imagePosition": "50% 44%"
  },
  {
    "id": "curiosity",
    "code": "OM-12",
    "name": "好奇号火星车",
    "enName": "Curiosity Rover",
    "agency": "NASA",
    "agencyLabel": "美国宇航局 NASA",
    "year": 2011,
    "category": "火星探测",
    "status": "active",
    "statusLabel": "● 巡视勘测",
    "heightM": 2.2,
    "spanM": 3,
    "massKg": 899,
    "destination": "火星盖尔陨石坑夏普山",
    "distanceKm": 225000000,
    "featured": false,
    "silhouette": "rover",
    "summary": "首次验证“空中吊车”着陆技术的核动力火星移动化学实验室，证实火星古代存在淡水湖泊。",
    "specs": [
      [
        "整车长度",
        "3.0 m"
      ],
      [
        "桅杆高度",
        "2.2 m"
      ],
      [
        "车体质量",
        "899 kg"
      ],
      [
        "能源类型",
        "MMRTG 核电池 (约 110 W)"
      ],
      [
        "科学载荷质量",
        "75 kg (10 套分析仪器)"
      ],
      [
        "服役时长",
        "超过 4,300 个火星日"
      ]
    ],
    "subsystems": [
      {
        "id": "chemcam",
        "name": "激光诱导击穿光谱桅杆",
        "x": 218,
        "y": 66,
        "desc": "发射脉冲激光汽化 7 米外岩石表面，通过等离子体光谱快速判定矿物成分。"
      },
      {
        "id": "arm",
        "name": "2.1m 冲击钻探机械臂",
        "x": 266,
        "y": 142,
        "desc": "钻取火星沉积岩粉末并送入车腹微型质谱仪分析古代有机分子。"
      },
      {
        "id": "mmrtg",
        "name": "尾部核电源散热鳍",
        "x": 102,
        "y": 126,
        "desc": "不受火星沙尘暴遮蔽影响，支持常年不间断攀登夏普山分层地貌。"
      }
    ],
    "milestones": [
      [
        "2011-11",
        "发射奔赴火星盖尔陨石坑"
      ],
      [
        "2012-08",
        "首次以空中吊车精准悬停软着陆"
      ],
      [
        "2013-03",
        "在黄刀湾泥岩证实古代宜居淡水环境"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 657,
    "imageCredit": "NASA / JPL-Caltech / MSSS (PIA19808) · Public Domain (NASA/JPL-Caltech/MSSS)",
    "ra": "14h 15m",
    "dec": "+12° 00'",
    "epoch": "1.52 AU",
    "orbitRadius": 0.5,
    "orbitAngle": 220,
    "imageFile": "images/curiosity.webp",
    "imageKind": "photo",
    "imageKindLabel": "火星实拍",
    "imageSubject": "好奇号火星车在盖尔陨石坑 Buckskin 岩层自拍拼接影像",
    "imageMission": "火星科学实验室 / 好奇号",
    "imageLicense": "Public Domain (NASA/JPL-Caltech/MSSS)",
    "imageAttribution": "NASA / JPL-Caltech / MSSS (PIA19808)",
    "imageSourceUrl": "https://photojournal.jpl.nasa.gov/catalog/PIA19808",
    "imagePosition": "50% 46%"
  },
  {
    "id": "perseverance",
    "code": "OM-13",
    "name": "毅力号与机智号",
    "enName": "Perseverance & Ingenuity",
    "agency": "NASA",
    "agencyLabel": "美国宇航局 NASA",
    "year": 2020,
    "category": "火星探测",
    "status": "active",
    "statusLabel": "● 采样勘测",
    "heightM": 2.2,
    "spanM": 3,
    "massKg": 1025,
    "destination": "火星杰泽罗古三角洲",
    "distanceKm": 225000000,
    "featured": false,
    "silhouette": "rover",
    "summary": "承担火星古三角洲岩芯密封采样与就位制氧验证，并释放机智号实现地外行星动力首飞。",
    "specs": [
      [
        "整车长度",
        "3.0 m"
      ],
      [
        "桅杆高度",
        "2.2 m"
      ],
      [
        "车体质量",
        "1,025 kg"
      ],
      [
        "制氧试验装置",
        "MOXIE (二氧化碳电解产氧)"
      ],
      [
        "伴随旋翼机",
        "机智号 (72 次火星大气飞行)"
      ],
      [
        "密封岩芯样本管",
        "43 支钛合金采样管"
      ]
    ],
    "subsystems": [
      {
        "id": "moxie",
        "name": "MOXIE 原位制氧单元",
        "x": 162,
        "y": 130,
        "desc": "首次在地外行星从稀薄 CO2 大气中稳定电解产出高纯氧气，验证载人登火前哨技术。"
      },
      {
        "id": "sample",
        "name": "腹部岩芯封装缓存舱",
        "x": 178,
        "y": 168,
        "desc": "超洁净机械手将钻取的古湖相岩芯气密封装，待未来返回任务拾取。"
      },
      {
        "id": "wheel",
        "name": "加厚钛合金抗磨车轮",
        "x": 180,
        "y": 194,
        "desc": "汲取好奇号轮面穿孔教训，优化轮毂壁厚与波浪胎纹提升长距耐久度。"
      }
    ],
    "milestones": [
      [
        "2021-02-18",
        "利用地形相对导航自主避障着陆杰泽罗坑"
      ],
      [
        "2021-04-19",
        "机智号完成人类首次地外行星受控动力飞行"
      ],
      [
        "2023-09",
        "MOXIE 圆满达成 122 g 火星制氧实验目标"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 794,
    "imageCredit": "NASA / JPL-Caltech / MSSS (PIA24542) · Public Domain (NASA/JPL-Caltech/MSSS)",
    "ra": "12h 18m",
    "dec": "+18° 23'",
    "epoch": "1.52 AU",
    "orbitRadius": 0.64,
    "orbitAngle": 124,
    "imageFile": "images/perseverance.webp",
    "imageKind": "photo",
    "imageKindLabel": "火星实拍",
    "imageSubject": "毅力号火星车与机智号无人直升机在杰泽罗陨石坑同框自拍",
    "imageMission": "火星 2020 / 毅力号与机智号",
    "imageLicense": "Public Domain (NASA/JPL-Caltech/MSSS)",
    "imageAttribution": "NASA / JPL-Caltech / MSSS (PIA24542)",
    "imageSourceUrl": "https://photojournal.jpl.nasa.gov/catalog/PIA24542",
    "imagePosition": "50% 45%"
  },
  {
    "id": "parker",
    "code": "OM-14",
    "name": "帕克太阳探测器",
    "enName": "Parker Solar Probe",
    "agency": "NASA",
    "agencyLabel": "美国宇航局 NASA",
    "year": 2018,
    "category": "深空天文",
    "status": "active",
    "statusLabel": "● 抵近日冕",
    "heightM": 3,
    "spanM": 2.3,
    "massKg": 685,
    "destination": "太阳外层日冕 (距日面 610 万 km)",
    "distanceKm": 149600000,
    "featured": false,
    "silhouette": "deep-probe",
    "summary": "人类首个真正“触碰”太阳大气日冕的探测器，近日点速度突破 69 万 km/h 创人造物极速。",
    "specs": [
      [
        "整机高度",
        "3.0 m"
      ],
      [
        "碳碳隔热盾直径",
        "2.3 m (厚 11.4 cm)"
      ],
      [
        "发射质量",
        "685 kg"
      ],
      [
        "隔热盾向阳耐温",
        "约 1,377°C (背阳维持 30°C)"
      ],
      [
        "近日点极速",
        "约 192 km/s (692,000 km/h)"
      ],
      [
        "借力行星",
        "7 次金星引力制动降轨"
      ]
    ],
    "subsystems": [
      {
        "id": "tps",
        "name": "11.4cm 碳碳复合隔热盾",
        "x": 180,
        "y": 54,
        "desc": "白色氧化铝涂层反射强辐射，将太阳直射热流牢牢阻隔在阴影锥之外。"
      },
      {
        "id": "cool",
        "name": "液态水循环冷却太阳翼",
        "x": 112,
        "y": 130,
        "desc": "逼近日面时自动收折躲入盾影，仅露出边缘由加压去离子水循环控温。"
      },
      {
        "id": "cup",
        "name": "法拉第杯太阳风探针",
        "x": 246,
        "y": 92,
        "desc": "唯一伸出隔热盾的钛锆钼合金探头，直接测量百万度日冕离子流速。"
      }
    ],
    "milestones": [
      [
        "2018-08",
        "德尔塔 IV 重型火箭发射进入太阳轨道"
      ],
      [
        "2021-04",
        "首次穿越阿尔芬临界面正式进入太阳大气"
      ],
      [
        "2024-12",
        "抵达距太阳表面仅 610 万公里历史最近点"
      ]
    ],
    "imageWidth": 853,
    "imageHeight": 1280,
    "imageCredit": "NASA / Kim Shiflett (KSC-20180419-PH_KLS01_0054) · Public Domain (NASA)",
    "ra": "00h 04m",
    "dec": "+01° 12'",
    "epoch": "0.046 AU",
    "orbitRadius": 0.16,
    "orbitAngle": 205,
    "imageFile": "images/parker.webp",
    "imageKind": "photo",
    "imageKindLabel": "总装实拍",
    "imageSubject": "帕克太阳探测器在洁净室展开电场天线并进行集成测试",
    "imageMission": "帕克太阳探测器（NASA/JHUAPL）",
    "imageLicense": "Public Domain (NASA)",
    "imageAttribution": "NASA / Kim Shiflett (KSC-20180419-PH_KLS01_0054)",
    "imageSourceUrl": "https://images.nasa.gov/details/KSC-20180419-PH_KLS01_0054",
    "imagePosition": "50% 34%"
  },
  {
    "id": "newhorizons",
    "code": "OM-15",
    "name": "新视野号探测器",
    "enName": "New Horizons",
    "agency": "NASA",
    "agencyLabel": "美国宇航局 NASA",
    "year": 2006,
    "category": "深空天文",
    "status": "active",
    "statusLabel": "● 柯伊伯带",
    "heightM": 2.1,
    "spanM": 2.7,
    "massKg": 478,
    "destination": "冥王星与柯伊伯带 (60 AU)",
    "distanceKm": 9000000000,
    "featured": false,
    "silhouette": "deep-probe",
    "summary": "以极高发射速度直奔太阳系边缘，首次揭开冥王星氮冰心形平原与柯伊伯带天体“天空”真容。",
    "specs": [
      [
        "主天线口径",
        "2.1 m"
      ],
      [
        "最大外形展宽",
        "2.7 m"
      ],
      [
        "发射质量",
        "478 kg"
      ],
      [
        "离地逃逸初速",
        "16.26 km/s"
      ],
      [
        "飞掠冥王星距离",
        "12,500 km"
      ],
      [
        "当前单程光时",
        "约 8 小时 20 分钟"
      ]
    ],
    "subsystems": [
      {
        "id": "lorri",
        "name": "LORRI 远程侦察成像仪",
        "x": 146,
        "y": 124,
        "desc": "口径 20.8 cm 全碳化硅望远镜，在微弱太阳光下以百米分辨率拍摄冥王星。"
      },
      {
        "id": "dish",
        "name": "2.1m X波段通信天线",
        "x": 180,
        "y": 58,
        "desc": "在 50 亿公里外以 1–2 kbps 速率用时 15 个月将全部高清数据回传地球。"
      },
      {
        "id": "rtg",
        "name": "单台核热电发生器",
        "x": 254,
        "y": 146,
        "desc": "为三角钢琴大小的轻量化星体提供深空长周期巡航电力。"
      }
    ],
    "milestones": [
      [
        "2006-01",
        "创造最快直接离开地球轨道发射速度"
      ],
      [
        "2015-07-14",
        "近距飞掠冥王星与冥卫一系统"
      ],
      [
        "2019-01-01",
        "飞掠人类探测最远小天体 486958 阿罗科斯"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 819,
    "imageCredit": "NASA / KSC · Public Domain (NASA)",
    "ra": "19h 48m",
    "dec": "-19° 52'",
    "epoch": "59.8 AU",
    "orbitRadius": 0.9,
    "orbitAngle": 152,
    "imageFile": "images/newhorizons.webp",
    "imageKind": "photo",
    "imageKindLabel": "总装实拍",
    "imageSubject": "新视野号探测器在肯尼迪航天中心洁净室进行发射前集成测试",
    "imageMission": "新视野号（NASA/JHUAPL）",
    "imageLicense": "Public Domain (NASA)",
    "imageAttribution": "NASA / KSC",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:New_Horizons_1.jpg",
    "imagePosition": "50% 44%"
  },
  {
    "id": "cassini",
    "code": "OM-16",
    "name": "卡西尼-惠更斯号",
    "enName": "Cassini-Huygens",
    "agency": "JOINT",
    "agencyLabel": "NASA / ESA / ASI",
    "year": 1997,
    "category": "深空天文",
    "status": "retired",
    "statusLabel": "■ 壮烈收官",
    "heightM": 6.7,
    "spanM": 4,
    "massKg": 5712,
    "destination": "土星光环与土卫六泰坦",
    "distanceKm": 1430000000,
    "featured": false,
    "silhouette": "deep-probe",
    "summary": "环绕土星系统深耕 13 年的旗舰任务，释放欧空局惠更斯号登陆土卫六并发现土卫二地下冰海羽流。",
    "specs": [
      [
        "整机高度",
        "6.7 m"
      ],
      [
        "主天线直径",
        "4.0 m"
      ],
      [
        "发射总质量",
        "5,712 kg (推进剂占比 55%)"
      ],
      [
        "在土星环绕时长",
        "13 年 (294 圈轨道)"
      ],
      [
        "科学仪器数量",
        "12 台主载荷 + 惠更斯 6 台"
      ],
      [
        "土星单程光时",
        "约 79 分钟"
      ]
    ],
    "subsystems": [
      {
        "id": "hga",
        "name": "4m 意大利高增益天线",
        "x": 180,
        "y": 52,
        "desc": "穿越内太阳系时兼作巨型遮阳伞，抵御金星近距离强太阳热辐射。"
      },
      {
        "id": "huygens",
        "name": "惠更斯号着陆器",
        "x": 244,
        "y": 132,
        "desc": "欧空局研制，2005 年穿透土卫六橙色浓雾实现外太阳系天体首次着陆。"
      },
      {
        "id": "prop",
        "name": "双主发动机推进舱",
        "x": 180,
        "y": 182,
        "desc": "携带 3.1 吨推进剂，支撑长达 13 年数十次土卫六引力借力变轨。"
      }
    ],
    "milestones": [
      [
        "1997-10",
        "发射启程历经 7 年金星-地球-木星借力"
      ],
      [
        "2004-07",
        "成功入轨成为人类首个土星人造卫星"
      ],
      [
        "2005-01",
        "惠更斯号传回土卫六液态甲烷河道实景"
      ],
      [
        "2017-09",
        "受控坠入土星大气以防污染潜在宜居卫星"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 1059,
    "imageCredit": "NASA / JPL (PIA04603) · Public Domain (NASA/JPL)",
    "ra": "21h 08m",
    "dec": "-17° 34'",
    "epoch": "9.54 AU",
    "orbitRadius": 0.8,
    "orbitAngle": 236,
    "imageFile": "images/cassini.webp",
    "imageKind": "photo",
    "imageKindLabel": "总装实拍",
    "imageSubject": "卡西尼-惠更斯号探测器在 JPL 航天器总装厂房内实拍",
    "imageMission": "卡西尼-惠更斯号（NASA/ESA/ASI）",
    "imageLicense": "Public Domain (NASA/JPL)",
    "imageAttribution": "NASA / JPL (PIA04603)",
    "imageSourceUrl": "https://photojournal.jpl.nasa.gov/catalog/PIA04603",
    "imagePosition": "50% 34%"
  },
  {
    "id": "rosetta",
    "code": "OM-17",
    "name": "罗塞塔与菲莱号",
    "enName": "Rosetta & Philae",
    "agency": "ESA",
    "agencyLabel": "欧洲空间局 ESA",
    "year": 2004,
    "category": "小天体探测",
    "status": "retired",
    "statusLabel": "■ 圆满归档",
    "heightM": 2.8,
    "spanM": 32,
    "massKg": 3000,
    "destination": "67P 楚留莫夫彗星",
    "distanceKm": 510000000,
    "featured": false,
    "silhouette": "relay",
    "summary": "首次实现长期伴飞彗星并投放菲莱着陆器完成彗核表面着陆，揭示太阳系诞生初期原始冰尘成分。",
    "specs": [
      [
        "双翼总展宽",
        "32.0 m (总面积 64 m2)"
      ],
      [
        "星体主箱尺寸",
        "2.8 m x 2.1 m x 2.0 m"
      ],
      [
        "发射质量",
        "3,000 kg (菲莱号 100 kg)"
      ],
      [
        "深空休眠时长",
        "31 个月自主唤醒"
      ],
      [
        "伴飞彗星时长",
        "超过 2 年"
      ],
      [
        "最远光伏工作距",
        "距太阳 5.3 AU"
      ]
    ],
    "subsystems": [
      {
        "id": "wings",
        "name": "32m 弱光深空太阳翼",
        "x": 100,
        "y": 118,
        "desc": "专攻木星轨道级极弱太阳光照的低强度低温 (LILT) 光伏电池阵。"
      },
      {
        "id": "philae",
        "name": "菲莱号彗核着陆器",
        "x": 244,
        "y": 152,
        "desc": "在微重力彗核表面借助鱼叉与冰螺钉锚定，开展原位化学分析。"
      },
      {
        "id": "osiris",
        "name": "OSIRIS 双镜成像系统",
        "x": 180,
        "y": 118,
        "desc": "以厘米级精度测绘 67P 双叶彗核喷发尘流与地形演化。"
      }
    ],
    "milestones": [
      [
        "2004-03",
        "发射开启长达 10 年的 64 亿公里追星之旅"
      ],
      [
        "2014-08",
        "追上 67P 彗星建立人类首个彗星环绕轨道"
      ],
      [
        "2014-11",
        "菲莱号实现人类首次受控登陆彗星表面"
      ]
    ],
    "imageWidth": 1024,
    "imageHeight": 1024,
    "imageCredit": "ESA / Rosetta / Philae / CIVA (处理：semeion.photo) · CC BY-SA 4.0 (原始数据 ESA/Rosetta/Philae/CIVA, CC BY-SA 3.0 IGO)",
    "ra": "16h 24m",
    "dec": "-11° 08'",
    "epoch": "3.46 AU",
    "orbitRadius": 0.68,
    "orbitAngle": 280,
    "imageFile": "images/rosetta.webp",
    "imageKind": "photo",
    "imageKindLabel": "在轨实拍",
    "imageSubject": "罗塞塔号太阳翼与 67P 楚留莫夫彗星同框自拍（菲莱 CIVA 相机）",
    "imageMission": "罗塞塔与菲莱号（ESA）",
    "imageLicense": "CC BY-SA 4.0 (原始数据 ESA/Rosetta/Philae/CIVA, CC BY-SA 3.0 IGO)",
    "imageAttribution": "ESA / Rosetta / Philae / CIVA (处理：semeion.photo)",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Rosetta_and_67P-Churyumov-Gerasimenko_(55518050611).png",
    "imagePosition": "50% 28%"
  },
  {
    "id": "hayabusa2",
    "code": "OM-18",
    "name": "隼鸟二号探测器",
    "enName": "Hayabusa2",
    "agency": "JAXA",
    "agencyLabel": "日本宇宙航空研究开发机构",
    "year": 2014,
    "category": "小天体探测",
    "status": "enroute",
    "statusLabel": "▲ 拓展巡航",
    "heightM": 1.4,
    "spanM": 6,
    "massKg": 609,
    "destination": "小行星龙宫 (已采样返回)",
    "distanceKm": 300000000,
    "featured": false,
    "silhouette": "relay",
    "summary": "采用电推离子发动机与动能撞击器，成功采集 C 型碳质小行星龙宫次表层原始样本并送回地球。",
    "specs": [
      [
        "箱体高度",
        "1.4 m"
      ],
      [
        "太阳翼展宽",
        "6.0 m"
      ],
      [
        "发射质量",
        "609 kg"
      ],
      [
        "主推进系统",
        "4 台 μ10 微波放电离子推力器"
      ],
      [
        "带回龙宫样本",
        "5.4 g (超原定目标 50 倍)"
      ],
      [
        "拓展任务目标",
        "2031 年飞掠小行星 1998 KY26"
      ]
    ],
    "subsystems": [
      {
        "id": "horn",
        "name": "弹丸触地采样筒",
        "x": 180,
        "y": 184,
        "desc": "轻触龙宫表面瞬间发射 5g 钽弹丸激起碎屑，借反弹收集原始岩粒。"
      },
      {
        "id": "sci",
        "name": "SCI 人工撞击器",
        "x": 242,
        "y": 124,
        "desc": "引爆铜制弹体在龙宫表面造出直径 14 米人工陨石坑，暴露未风化深层岩层。"
      },
      {
        "id": "ion",
        "name": "四联氙气离子推进器",
        "x": 118,
        "y": 132,
        "desc": "微推力超高比冲连续工作数千小时，以极少推进剂实现星际往返。"
      }
    ],
    "milestones": [
      [
        "2014-12",
        "发射前往近地碳质小行星龙宫"
      ],
      [
        "2019-04",
        "成功实施首次小行星人工撞击取样坑实验"
      ],
      [
        "2020-12",
        "密封舱精准着陆澳大利亚沙漠，母船继续深空拓展"
      ]
    ],
    "imageWidth": 1080,
    "imageHeight": 720,
    "imageCredit": "Σ64 / Wikimedia Commons · CC BY 4.0",
    "ra": "22h 15m",
    "dec": "-06° 19'",
    "epoch": "1.19 AU",
    "orbitRadius": 0.56,
    "orbitAngle": 88,
    "imageFile": "images/hayabusa2.webp",
    "imageKind": "model-photo",
    "imageKindLabel": "模型实拍",
    "imageSubject": "隼鸟二号探测器全尺寸实体展示模型（JAXA 筑波宇宙中心）",
    "imageMission": "隼鸟二号小行星采样返回任务（JAXA）",
    "imageLicense": "CC BY 4.0",
    "imageAttribution": "Σ64 / Wikimedia Commons",
    "imageSourceUrl": "https://commons.wikimedia.org/wiki/File:Full-scale_model_of_Hayabusa_2,_JAXA_01.jpg",
    "imagePosition": "50% 48%"
  }
];

export const SPACECRAFT: readonly SpacecraftRecord[] = RAW_SPACECRAFT.map((item) => ({
  ...item,
  image: resolveAssetUrl(item.imageFile),
}));

export const LIGHT_TARGETS: readonly LightTarget[] = [
  {
    "id": "leo",
    "name": "天宫空间站（近地轨道）",
    "shortName": "天宫空间站",
    "promptTarget": "天宫空间站",
    "km": 400,
    "au": "0.000003 AU",
    "note": "约 400 km 轨道高度，真空直连往返仅约 2.7 ms",
    "distanceContext": "示例取近地轨道 400 km 真空直连距离（实际天地中继链路会叠加少量编解码与转发时延）。"
  },
  {
    "id": "moon",
    "name": "月球（地月平均距离）",
    "shortName": "月球",
    "promptTarget": "月球",
    "km": 384400,
    "au": "0.00257 AU",
    "note": "阿波罗与嫦娥任务通信基准，适合实时感受 2.56 s 往返停顿",
    "distanceContext": "示例取地月平均距离 38.44 万 km（近地点约 36.3 万 km，远地点约 40.5 万 km）。"
  },
  {
    "id": "l2",
    "name": "日地拉格朗日 L2 点",
    "shortName": "日地 L2 点",
    "promptTarget": "韦伯望远镜（L2）",
    "km": 1500000,
    "au": "0.0100 AU",
    "note": "韦伯望远镜使命轨道位置，一问一答约 10 秒",
    "distanceContext": "示例取日地拉格朗日 L2 点参考距离 150 万 km（望远镜绕 L2 晕轨道实距略有起伏）。"
  },
  {
    "id": "mars-min",
    "name": "火星（大冲近距窗口）",
    "shortName": "火星 · 近距",
    "promptTarget": "近距火星",
    "km": 55700000,
    "au": "0.372 AU",
    "note": "火星大冲最近通信窗口，秒回也得等 6 分多钟",
    "distanceContext": "示例取火星大冲近距约 5,570 万 km（约每 26 个月出现一次近距窗口）。"
  },
  {
    "id": "mars-avg",
    "name": "火星（地火平均距离）",
    "shortName": "火星 · 平均",
    "promptTarget": "火星",
    "km": 225000000,
    "au": "1.504 AU",
    "note": "地球无法实时遥控，火星着陆只能依赖探测器自主决策",
    "distanceContext": "示例取地火平均距离 2.25 亿 km（受双方公转影响，实际在约 5,570 万 km 至 4.01 亿 km 间波动，往返约 6–45 分钟）。"
  },
  {
    "id": "jupiter",
    "name": "木星（地木平均距离）",
    "shortName": "木星",
    "promptTarget": "木星",
    "km": 778500000,
    "au": "5.204 AU",
    "note": "发出一句问候，等回音够看完半部电影",
    "distanceContext": "示例取地木平均参考距离 7.785 亿 km（约 5.204 AU；实际随公转在 5.9–9.7 亿 km 间变化）。"
  },
  {
    "id": "saturn",
    "name": "土星（卡西尼号轨道）",
    "shortName": "土星",
    "promptTarget": "土星",
    "km": 1433500000,
    "au": "9.582 AU",
    "note": "卡西尼号最终坠入土星时，地球 79 分钟后才收到最后信号",
    "distanceContext": "示例取土星平均参考距离 14.335 亿 km（约 9.582 AU；实际随公转在 12–16.6 亿 km 间变化）。"
  },
  {
    "id": "voyager",
    "name": "旅行者一号（星际空间）",
    "shortName": "旅行者一号",
    "promptTarget": "旅行者一号",
    "km": 24800000000,
    "au": "165.8 AU",
    "note": "一去一回接近两天两夜，仍在以约 17 km/s 继续远去",
    "distanceContext": "示例取约 248 亿 km（约 165.8 AU）参考距离，随星际巡航持续增加。"
  }
];

const numFmt = new Intl.NumberFormat("zh-CN");
const massFmt1 = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

export function formatMass(kg: number): string {
  if (kg >= 10000) return `${massFmt1.format(kg / 1000)}\u00A0t`;
  return `${numFmt.format(kg)}\u00A0kg`;
}

export function formatDistanceKm(km: number): string {
  if (km >= 1e8) return `${(km / 1e8).toFixed(2)}\u00A0亿\u00A0km`;
  if (km >= 1e4) return `${numFmt.format(Math.round(km / 1e4))}\u00A0万\u00A0km`;
  return `${numFmt.format(km)}\u00A0km`;
}

/**
 * Formats light travel time with safe carry logic (never produces `1 min 60 s` or `0 h 60 min`).
 * Pass `precise: true` to preserve 0.1 s precision under 1 hour so one-way × 2 matches round-trip cleanly.
 */
export function formatLightTime(
  seconds: number,
  options?: { precise?: boolean }
): string {
  const safe = Math.max(0, seconds);
  const precise = Boolean(options?.precise);

  if (safe < 1) {
    const ms = safe * 1000;
    return `${ms < 10 ? ms.toFixed(2) : ms.toFixed(1)}\u00A0ms`;
  }
  if (safe < 60) {
    return `${safe.toFixed(2)}\u00A0s`;
  }
  if (safe < 3600) {
    if (precise) {
      const totalTenths = Math.round(safe * 10);
      const mins = Math.floor(totalTenths / 600);
      const remTenths = totalTenths % 600;
      const secs = remTenths / 10;
      if (mins >= 60) {
        const h = Math.floor(mins / 60);
        const rm = mins % 60;
        return `${h}\u00A0h\u00A0${String(rm).padStart(2, "0")}\u00A0min`;
      }
      const whole = Math.floor(secs);
      const frac = Math.round((secs - whole) * 10);
      return `${mins}\u00A0min\u00A0${String(whole).padStart(2, "0")}.${frac}\u00A0s`;
    }
    const totalSec = Math.round(safe);
    if (totalSec >= 3600) {
      const h = Math.floor(totalSec / 3600);
      const rm = Math.floor((totalSec % 3600) / 60);
      return `${h}\u00A0h\u00A0${String(rm).padStart(2, "0")}\u00A0min`;
    }
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}\u00A0min\u00A0${String(s).padStart(2, "0")}\u00A0s`;
  }
  const totalSec = Math.round(safe);
  const h = Math.floor(totalSec / 3600);
  const rm = Math.floor((totalSec % 3600) / 60);
  const rs = totalSec % 60;
  if (precise) {
    return `${h}\u00A0h\u00A0${String(rm).padStart(2, "0")}\u00A0min\u00A0${String(rs).padStart(2, "0")}\u00A0s`;
  }
  const totalMin = Math.round(safe / 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${hh}\u00A0h\u00A0${String(mm).padStart(2, "0")}\u00A0min`;
}
