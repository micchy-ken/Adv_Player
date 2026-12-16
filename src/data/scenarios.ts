/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * (Triggering sync for GitHub deployment)
 */

import { ScenarioConfig, BlogItem } from '../types';
import FemaleBossUrl from '../assets/images/anime_female_boss_1781746518604.jpg';
import MaleSubordinateUrl from '../assets/images/anime_male_subordinate_1781746532145.jpg';

import PrincessUrl from '../assets/images/anime_princess_character_1781857495287.jpg';
import KnightUrl from '../assets/images/anime_knight_character_1781857508769.jpg';
import HeroUrl from '../assets/images/anime_hero_character_1781857522707.jpg';
import DemonKingUrl from '../assets/images/anime_demon_king_character_1781857533496.jpg';
import FantasyBgUrl from '../assets/images/anime_fantasy_road_background_1781857544323.jpg';
import MedievalPalaceUrl from '../assets/images/medieval_palace_1782112684164.jpg';

import OlUrl from '../assets/images/anime_yukari_longhair_casual_1782096845522.jpg';
import SagariUrl from '../assets/images/anime_sagari_casual_restored_1782097004534.jpg';
import CafeBgUrl from '../assets/images/anime_cafe_interior_background_1782089353718.jpg';
import DvergUrl from '../assets/images/anime_warrior_dverg_1782089508987.jpg';
import AlUrl from '../assets/images/anime_cat_fairy_al_1782089520532.jpg';
import RuggedMountainPathUrl from '../assets/images/rugged_mountain_path_1782112671288.jpg';

import MysteriousWomanLightUrl from '../assets/images/mysterious_woman_light_white_1782171906086.jpg';
import TavernCafeUpdatedUrl from '../assets/images/fantasy_tavern_cafe_1782171567215.jpg';
import MountainPathUpdatedUrl from '../assets/images/fantasy_mountain_path_1782171580450.jpg';
import OgreUrl from '../assets/images/fantasy_ogre_portrait_1782187122969.jpg';
import WeakOgreUrl from '../assets/images/weak_ogre_monster_1782197619974.jpg';
import FernandaUrl from '../assets/images/fernanda_revealed_warm_1782196252219.jpg';
import DianeUrl from '../assets/images/diane_younger_1782194161290.jpg';
import FantasyPlainsUrl from '../assets/images/fantasy_plains_background_1782199323597.jpg';

import AnimeMageUrl from '../assets/images/anime_mage_bust_up_1782273986131.jpg';
import AnimeMysteriousManUrl from '../assets/images/anime_mysterious_man_bust_up_1782273999879.jpg';
import AnimeLarsModernUrl from '../assets/images/anime_lars_modern.jpg';
import AnimeCityCrowdBgUrl from '../assets/images/anime_city_crowd_bg_1782274016880.jpg';
import AnimeMedievalForestBgUrl from '../assets/images/anime_medieval_forest_bg_1782274030440.jpg';
import AnimeCaveInteriorBgUrl from '../assets/images/anime_cave_interior_bg_1782274043186.jpg';

import AnimeHouseGardenBgUrl from '../assets/images/anime_house_garden_bg_1782275882765.jpg';
import PopAlienKamuUrl from '../assets/images/kimo_alien_kamu_1782367685256.jpg';
import PopAlienMuniUrl from '../assets/images/kimo_alien_muni_1782367700181.jpg';
import PopAliensTogetherUrl from '../assets/images/kimo_aliens_pair_1782367716150.jpg';

import AnimeMineBgUrl from '../assets/images/anime_mine_background_1784271457445.jpg';
import MaruoUrl from '../assets/images/anime_maruo_construction_1784271472923.jpg';
import MaruoAfterUrl from '../assets/images/anime_maruo_after_handsome_1784271485663.jpg';
import AnimeDetectiveShojiUrl from '../assets/images/anime_detective_shoji_1784274378913.jpg';
import AnimeMedievalVillageBgUrl from '../assets/images/anime_medieval_village_bg_1784763737965.jpg';
import AnimeWizardJeanUrl from '../assets/images/jean_black_mage_1797236909632.jpg';
import JeanBoyhoodApprenticeUrl from '../assets/images/jean_boyhood_apprentice_1797257640484.jpg';
import AnimeBoyIssueUrl from '../assets/images/issue_tied_hair_1797236911771.jpg';
import AnimeGirlIssueUrl from '../assets/images/issue_female_form_1797236910953.jpg';
import DindElderButlerUrl from '../assets/images/dind_elder_butler_1797237358033.jpg';
import WolfBlackCrowUrl from '../assets/images/wolf_black_crow_1797237359063.jpg';
import TedMedievalRuffianUrl from '../assets/images/ted_medieval_ruffian_1797237360247.jpg';
import GiriHoodedMageUrl from '../assets/images/giri_hooded_mage_1797237361729.jpg';
import TeraSilverExecutiveUrl from '../assets/images/tera_silver_executive_1797237362107.jpg';
import NiarieSilverSisterUrl from '../assets/images/niarie_silver_sister_1797237364977.jpg';
import GoddessIshuilUrl from '../assets/images/goddess_ishuil_portrait_1797237878857.jpg';
import DemonRealmBeastUrl from '../assets/images/demon_realm_beast_1797237880250.jpg';
import IssueGuestroomDayUrl from '../assets/images/issue_guestroom_day_1797237882028.jpg';
import IssueGuestroomNightUrl from '../assets/images/issue_guestroom_night_1797237881198.jpg';
import IssueBackyardMorningUrl from '../assets/images/issue_backyard_morning_1797237882199.jpg';
import DindStudyDayUrl from '../assets/images/dind_study_day_1797237882960.jpg';
import DindStudySunsetUrl from '../assets/images/dind_study_sunset_1797253967068.jpg';
import IssueHouseRoadUrl from '../assets/images/issue_house_road_1797253967997.jpg';
import DeepGreenForestUrl from '../assets/images/deep_green_forest_1797253968533.jpg';
import ForestManaVisionUrl from '../assets/images/forest_mana_vision_1797253974371.jpg';
import ClearForestLakeUrl from '../assets/images/clear_forest_lake_1797253972193.jpg';
import PitchDarkForestUrl from '../assets/images/pitch_dark_forest_1797253970756.jpg';
import ScorchedBlackForestUrl from '../assets/images/scorched_black_forest_1797254325511.jpg';
import AirshipDeckSunsetUrl from '../assets/images/airship_deck_sunset_1797254329219.jpg';
import TedMansionFireUrl from '../assets/images/ted_mansion_fire_1797254329575.jpg';
import IshuilTempleRuinsUrl from '../assets/images/ishuil_temple_ruins_1797254331693.jpg';
import IshuilTempleAltarUrl from '../assets/images/ishuil_temple_altar_1797254332124.jpg';
import StoneOfRuinUrl from '../assets/images/stone_of_ruin_1797254850308.jpg';
import StoneOfRuinPendantUrl from '../assets/images/stone_of_ruin_pendant_1797254848694.jpg';
import DragonGateEmblemUrl from '../assets/images/dragon_gate_emblem_1797254848111.jpg';
import IssueHairTieUrl from '../assets/images/issue_hair_tie_1797254850334.jpg';
import PlushJeanDollUrl from '../assets/images/plush_jean_doll_1797254852393.jpg';
import ChalkBlackboardManaUrl from '../assets/images/chalk_blackboard_mana_1797254850342.jpg';
import RitualSilverDaggerUrl from '../assets/images/ritual_silver_dagger_1797255213836.jpg';
import MagicCommunicationMirrorUrl from '../assets/images/magic_communication_mirror_1797255215515.jpg';
import DragonGateMageUrl from '../assets/images/dragon_gate_mage_1797317864673.jpg';
import TedMansionGuestroomUrl from '../assets/images/ted_mansion_guestroom_1797317865434.jpg';
import ReverseMagicCircleUrl from '../assets/images/reverse_magic_circle_1797320298951.jpg';
import ReverseLightSpearsUrl from '../assets/images/reverse_light_spears_1797320300817.jpg';
import HundredEyesEmergenceUrl from '../assets/images/hundred_eyes_emergence_1797320302320.jpg';
import HundredEyesGazeBeamsUrl from '../assets/images/hundred_eyes_gaze_beams_1797320304752.jpg';
import GoddessLightTornadoUrl from '../assets/images/goddess_light_tornado_1797320303565.jpg';
import OminousBlackMiasmaUrl from '../assets/images/ominous_black_miasma_1797320304302.jpg';
import IssueLightBarrierUrl from '../assets/images/issue_light_barrier_1797320450291.jpg';

import CastleTownEmptyUrl from '../assets/images/castle_town_empty_1782344247711.jpg';
import FantasyGreatswordUrl from '../assets/images/fantasy_greatsword_1782344266255.jpg';
import AnimeHorizonBgUrl from '../assets/images/anime_horizon_background_1782368496132.jpg';
import HumanMaleSilhouetteUrl from '../assets/images/human_male_silhouette_1782368530945.jpg';
import HumanFemaleSilhouetteUrl from '../assets/images/human_female_silhouette_1782368561164.jpg';

import AnimeAkiUrl from '../assets/images/anime_aki_highschool_girl_1782456499877.jpg';
import AnimeAzarashiUrl from '../assets/images/anime_azarashi_otaku_boy_1782456515245.jpg';
import AnimeYokoUrl from '../assets/images/anime_yoko_bob_girl_1782456527259.jpg';
import AnimeDelinquentTrioUrl from '../assets/images/anime_delinquent_trio_1782456543516.jpg';

import StudyRoomBgUrl from '../assets/images/study_room_bg_1796126216155.jpg';
import HibikiPortraitUrl from '../assets/images/hibiki_portrait_1796126217329.jpg';
import SatoshiHorrorPortraitUrl from '../assets/images/satoshi_custom_horror.png';
import KamuParkBgUrl from '../assets/images/kamu_park_bg_1796131073417.jpg';
import KamuTownBgUrl from '../assets/images/kamu_town_bg_1796131073211.jpg';
import AnimeAtsushiUrl from '../assets/images/anime_atsushi_portrait_1796131364077.jpg';

import PressConferenceBgUrl from '../assets/images/press_conference_bg_1797236180840.jpg';
import PresidentWhiteSuitUrl from '../assets/images/president_white_suit_1797236180356.jpg';
import FemaleReporterGlassesUrl from '../assets/images/female_reporter_glasses_1797236181840.jpg';

export const DEFAULT_SCENARIOS: Record<string, ScenarioConfig> = {
  "汎用": {
    id: "汎用",
    themeColor: "slate",
    characters: {
      "男性": {
        key: "男性",
        displayName: "男性",
        avatarUrl: HumanMaleSilhouetteUrl,
        color: "#475569", // slate-600
        position: "left"
      },
      "女性": {
        key: "女性",
        displayName: "女性",
        avatarUrl: HumanFemaleSilhouetteUrl,
        color: "#f43f5e", // rose-500
        position: "right"
      }
    },
    scenes: {
      "標準": AnimeHorizonBgUrl,
      "地平線": AnimeHorizonBgUrl
    }
  },
  "上司と部下": {
    id: "上司と部下",
    themeColor: "amber",
    characters: {
      "上司": {
        key: "上司",
        displayName: "上司",
        avatarUrl: FemaleBossUrl,
        color: "#d97706", // amber-600
        position: "left"
      },
      "部下": {
        key: "部下",
        displayName: "部下",
        avatarUrl: MaleSubordinateUrl,
        color: "#2563eb", // blue-600
        position: "right"
      }
    },
    scenes: {
      "標準": "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80",
      "オフィス": "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80",
      "給湯室": "https://images.unsplash.com/photo-1588854337236-6889d631faa8?auto=format&fit=crop&w=1200&q=80"
    }
  },
  "ファンタジー": {
    id: "ファンタジー",
    themeColor: "indigo",
    characters: {
      "姫": {
        key: "姫",
        displayName: "姫",
        avatarUrl: PrincessUrl,
        color: "#f472b6", // pink-400
        position: "left"
      },
      "勇者": {
        key: "勇者",
        displayName: "勇者",
        avatarUrl: HeroUrl,
        color: "#ef4444", // red-500
        position: "left"
      },
      "騎士": {
        key: "騎士",
        displayName: "騎士",
        avatarUrl: KnightUrl,
        color: "#94a3b8", // slate-400
        position: "right"
      },
      "魔王": {
        key: "魔王",
        displayName: "魔王",
        avatarUrl: DemonKingUrl,
        color: "#a855f7", // purple-500
        position: "right"
      }
    },
    scenes: {
      "標準": FantasyBgUrl,
      "平原": FantasyBgUrl,
      "王宮": MedievalPalaceUrl
    }
  },
  "異世界オーガニックカレー": {
    id: "異世界オーガニックカレー",
    themeColor: "emerald",
    characters: {
      "由香里": {
        key: "由香里",
        displayName: "由香里",
        avatarUrl: OlUrl,
        color: "#10b981", // emerald-500
        position: "left"
      },
      "佐賀里": {
        key: "佐賀里",
        displayName: "佐賀里",
        avatarUrl: SagariUrl,
        color: "#f59e0b", // amber-500
        position: "right"
      },
      "ドヴェルグ": {
        key: "ドヴェルグ",
        displayName: "ドヴェルグ",
        avatarUrl: DvergUrl,
        color: "#6b7280", // gray-500
        position: "left"
      },
      "アル": {
        key: "アル",
        displayName: "アル",
        avatarUrl: AlUrl,
        color: "#ef4444", // red-500
        position: "right"
      },
      "魔法使い": {
        key: "魔法使い",
        displayName: "魔法使い",
        avatarUrl: AnimeMageUrl,
        color: "#c084fc", // purple-400
        position: "left"
      },
      "謎の女性": {
        key: "謎の女性",
        displayName: "謎の女性",
        avatarUrl: MysteriousWomanLightUrl,
        color: "#f8fafc", // slate-50
        position: "left"
      },
      "謎の男": {
        key: "謎の男",
        displayName: "謎の男",
        avatarUrl: AnimeMysteriousManUrl,
        color: "#475569", // slate-600
        position: "right"
      },
      "ラース": {
        key: "ラース",
        displayName: "ラース",
        avatarUrl: AnimeLarsModernUrl,
        color: "#3b82f6", // blue-500
        position: "left"
      },
      "オーガ": {
        key: "オーガ",
        displayName: "オーガ",
        avatarUrl: OgreUrl,
        color: "#166534", // green-800
        position: "right"
      },
      "雑魚オーガ": {
        key: "雑魚オーガ",
        displayName: "雑魚オーガ",
        avatarUrl: WeakOgreUrl,
        color: "#a3e635", // lime-400
        position: "right"
      },
      "マーリア": {
        key: "マーリア",
        displayName: "マーリア",
        avatarUrl: FernandaUrl,
        color: "#cbd5e1", // slate-300
        position: "left"
      },
      "フェルナンダ": {
        key: "フェルナンダ",
        displayName: "フェルナンダ",
        avatarUrl: DianeUrl,
        color: "#fecdd3", // rose-200
        position: "left"
      }
    },
    scenes: {
      "標準": TavernCafeUpdatedUrl,
      "カフェ": TavernCafeUpdatedUrl,
      "山岳": MountainPathUpdatedUrl,
      "平原": FantasyPlainsUrl,
      "城下町": CastleTownEmptyUrl,
      "都会の雑踏": AnimeCityCrowdBgUrl,
      "森の中": AnimeMedievalForestBgUrl,
      "洞窟": AnimeCaveInteriorBgUrl
    },
    items: {
      "大剣": {
        key: "大剣",
        name: "大剣",
        imageUrl: FantasyGreatswordUrl
      }
    }
  },
  "カムとムニのチキュウジン観察": {
    id: "カムとムニのチキュウジン観察",
    themeColor: "pink",
    characters: {
      "カム": {
        key: "カム",
        displayName: "カム",
        avatarUrl: PopAlienKamuUrl,
        color: "#ec4899", // pink-500
        position: "left"
      },
      "ムニ": {
        key: "ムニ",
        displayName: "ムニ",
        avatarUrl: PopAlienMuniUrl,
        color: "#f472b6", // pink-400
        position: "right"
      },
      "カムとムニ": {
        key: "カムとムニ",
        displayName: "カムとムニ",
        avatarUrl: PopAliensTogetherUrl,
        color: "#db2777", // pink-600
        position: "center"
      },
      "亜紀": {
        key: "亜紀",
        displayName: "亜紀",
        avatarUrl: AnimeAkiUrl,
        color: "#d97706",
        position: "left"
      },
      "アザラシ": {
        key: "アザラシ",
        displayName: "アザラシ",
        avatarUrl: AnimeAzarashiUrl,
        color: "#2563eb",
        position: "right"
      },
      "葉子": {
        key: "葉子",
        displayName: "葉子",
        avatarUrl: AnimeYokoUrl,
        color: "#475569",
        position: "left"
      },
      "不良ABC": {
        key: "不良ABC",
        displayName: "不良ABC",
        avatarUrl: AnimeDelinquentTrioUrl,
        color: "#dc2626",
        position: "center"
      },
      "篤史": {
        key: "篤史",
        displayName: "篤史",
        avatarUrl: AnimeAtsushiUrl,
        color: "#ea580c",
        position: "right"
      }
    },
    scenes: {
      "標準": AnimeHouseGardenBgUrl,
      "庭": AnimeHouseGardenBgUrl,
      "公園": KamuParkBgUrl,
      "街中": KamuTownBgUrl
    }
  },
  "攻装騎獣ドラゴンユンボ": {
    id: "攻装騎獣ドラゴンユンボ",
    themeColor: "amber",
    characters: {
      "丸雄": {
        key: "丸雄",
        displayName: "丸雄",
        avatarUrl: MaruoUrl,
        color: "#d97706",
        position: "left"
      },
      "丸雄アフター": {
        key: "丸雄アフター",
        displayName: "丸雄アフター",
        avatarUrl: MaruoAfterUrl,
        color: "#2563eb",
        position: "right"
      }
    },
    scenes: {
      "標準": AnimeMineBgUrl,
      "鉱山": AnimeMineBgUrl
    }
  },
  "皇帝陛下のラノベ作家": {
    id: "皇帝陛下のラノベ作家",
    themeColor: "slate",
    characters: {
      "東海林肇": {
        key: "東海林肇",
        displayName: "東海林肇",
        avatarUrl: AnimeDetectiveShojiUrl,
        color: "#64748b",
        position: "left"
      }
    },
    scenes: {
      "標準": CastleTownEmptyUrl,
      "街中": CastleTownEmptyUrl
    }
  },
  "黒い森の魔法使い": {
    id: "黒い森の魔法使い",
    themeColor: "indigo",
    characters: {
      "ジーン": {
        key: "ジーン",
        displayName: "ジーン",
        avatarUrl: AnimeWizardJeanUrl,
        color: "#6d28d9", // violet-700
        position: "left"
      },
      "ジーン（少年）": {
        key: "ジーン（少年）",
        displayName: "ジーン（少年）",
        avatarUrl: JeanBoyhoodApprenticeUrl,
        color: "#6366f1", // indigo-500
        position: "left"
      },
      "イシュー": {
        key: "イシュー",
        displayName: "イシュー",
        avatarUrl: AnimeBoyIssueUrl,
        color: "#38bdf8", // sky-400
        position: "right"
      },
      "イシュー（女）": {
        key: "イシュー（女）",
        displayName: "イシュー（女）",
        avatarUrl: AnimeGirlIssueUrl,
        color: "#fb7185", // rose-400
        position: "right"
      },
      "ディンド": {
        key: "ディンド",
        displayName: "ディンド",
        avatarUrl: DindElderButlerUrl,
        color: "#64748b", // slate-500
        position: "left"
      },
      "ヴォルフ": {
        key: "ヴォルフ",
        displayName: "ヴォルフ",
        avatarUrl: WolfBlackCrowUrl,
        color: "#334155", // slate-700
        position: "right"
      },
      "テッド": {
        key: "テッド",
        displayName: "テッド",
        avatarUrl: TedMedievalRuffianUrl,
        color: "#b45309", // amber-700
        position: "right"
      },
      "ギリ": {
        key: "ギリ",
        displayName: "ギリ",
        avatarUrl: GiriHoodedMageUrl,
        color: "#4c1d95", // violet-900
        position: "right"
      },
      "テラ": {
        key: "テラ",
        displayName: "テラ",
        avatarUrl: TeraSilverExecutiveUrl,
        color: "#2563eb", // blue-600
        position: "right"
      },
      "ナイアリー": {
        key: "ナイアリー",
        displayName: "ナイアリー",
        avatarUrl: NiarieSilverSisterUrl,
        color: "#94a3b8", // slate-400
        position: "left"
      },
      "女神イシュイル": {
        key: "女神イシュイル",
        displayName: "女神イシュイル",
        avatarUrl: GoddessIshuilUrl,
        color: "#e2e8f0", // slate-200
        position: "left"
      },
      "魔界の獣": {
        key: "魔界の獣",
        displayName: "魔界の獣",
        avatarUrl: DemonRealmBeastUrl,
        color: "#1e1b4b", // indigo-950
        position: "right"
      },
      "龍の門の魔導士": {
        key: "龍の門の魔導士",
        displayName: "龍の門の魔導士",
        avatarUrl: DragonGateMageUrl,
        color: "#475569", // slate-600
        position: "right"
      }
    },
    scenes: {
      "標準": AnimeMedievalVillageBgUrl,
      "中世の田舎町": AnimeMedievalVillageBgUrl,
      "黒い森": AnimeMedievalForestBgUrl,
      "イシューの家の客室（昼）": IssueGuestroomDayUrl,
      "イシューの家の客室（夜）": IssueGuestroomNightUrl,
      "イシューの家の裏庭（朝・昼）": IssueBackyardMorningUrl,
      "ディンドの書斎（昼）": DindStudyDayUrl,
      "ディンドの書斎（夕暮れ）": DindStudySunsetUrl,
      "イシューの家の前・街道（朝）": IssueHouseRoadUrl,
      "緑の森の奥（昼・通常）": DeepGreenForestUrl,
      "緑の森の奥（昼・マナ視覚化）": ForestManaVisionUrl,
      "森の中の澄んだ湖畔（昼）": ClearForestLakeUrl,
      "夜の暗い森（深夜）": PitchDarkForestUrl,
      "黒い森（焼けた魔の森）": ScorchedBlackForestUrl,
      "飛空挺の甲板（夕暮れ）": AirshipDeckSunsetUrl,
      "テッドの豪邸の客室": TedMansionGuestroomUrl,
      "テッドの豪邸の客室（夜・炎上）": TedMansionFireUrl,
      "女神イシュイルの神殿・外観（荒廃）": IshuilTempleRuinsUrl,
      "女神イシュイルの神殿・内部（祭壇）": IshuilTempleAltarUrl
    },
    items: {
      "破滅の石": {
        key: "破滅の石",
        name: "破滅の石",
        imageUrl: StoneOfRuinUrl
      },
      "破滅の石のペンダント": {
        key: "破滅の石のペンダント",
        name: "破滅の石のペンダント",
        imageUrl: StoneOfRuinPendantUrl
      },
      "「龍の門」の紋章": {
        key: "「龍の門」の紋章",
        name: "「龍の門」の紋章",
        imageUrl: DragonGateEmblemUrl
      },
      "イシューの髪留め紐": {
        key: "イシューの髪留め紐",
        name: "イシューの髪留め紐",
        imageUrl: IssueHairTieUrl
      },
      "ジーンの幻影": {
        key: "ジーンの幻影",
        name: "ジーンの幻影",
        imageUrl: PlushJeanDollUrl
      },
      "白墨とミニ黒板": {
        key: "白墨とミニ黒板",
        name: "白墨とミニ黒板",
        imageUrl: ChalkBlackboardManaUrl
      },
      "古びた儀式用の短剣": {
        key: "古びた儀式用の短剣",
        name: "古びた儀式用の短剣",
        imageUrl: RitualSilverDaggerUrl
      },
      "通信用の手鏡": {
        key: "通信用の手鏡",
        name: "通信用の手鏡",
        imageUrl: MagicCommunicationMirrorUrl
      },
      "逆魔導の魔方陣": {
        key: "逆魔導の魔方陣",
        name: "逆魔導の魔方陣",
        imageUrl: ReverseMagicCircleUrl
      },
      "逆魔導の光の槍": {
        key: "逆魔導の光の槍",
        name: "逆魔導の光の槍",
        imageUrl: ReverseLightSpearsUrl
      },
      "百の瞳の出現": {
        key: "百の瞳の出現",
        name: "百の瞳の出現",
        imageUrl: HundredEyesEmergenceUrl
      },
      "百の瞳の視線（光）": {
        key: "百の瞳の視線（光）",
        name: "百の瞳の視線（光）",
        imageUrl: HundredEyesGazeBeamsUrl
      },
      "女神降臨の光の竜巻": {
        key: "女神降臨の光の竜巻",
        name: "女神降臨の光の竜巻",
        imageUrl: GoddessLightTornadoUrl
      },
      "禍々しい黒い瘴気": {
        key: "禍々しい黒い瘴気",
        name: "禍々しい黒い瘴気",
        imageUrl: OminousBlackMiasmaUrl
      },
      "イシューの光の結界": {
        key: "イシューの光の結界",
        name: "イシューの光の結界",
        imageUrl: IssueLightBarrierUrl
      }
    }
  },
  "ぬうぼうさん": {
    id: "ぬうぼうさん",
    themeColor: "slate",
    characters: {
      "ヒビキ": {
        key: "ヒビキ",
        displayName: "ヒビキ",
        avatarUrl: HibikiPortraitUrl,
        color: "#94a3b8", // slate-400
        position: "left"
      },
      "サトシ": {
        key: "サトシ",
        displayName: "サトシ",
        avatarUrl: SatoshiHorrorPortraitUrl,
        color: "#dc2626", // red-600
        position: "right"
      }
    },
    scenes: {
      "標準": StudyRoomBgUrl,
      "勉強部屋": StudyRoomBgUrl
    }
  },
  "妄想会見": {
    id: "妄想会見",
    themeColor: "indigo",
    characters: {
      "社長": {
        key: "社長",
        displayName: "社長",
        avatarUrl: PresidentWhiteSuitUrl,
        color: "#d97706", // amber-600
        position: "left"
      },
      "女記者": {
        key: "女記者",
        displayName: "女記者",
        avatarUrl: FemaleReporterGlassesUrl,
        color: "#2563eb", // blue-600
        position: "right"
      }
    },
    scenes: {
      "標準": PressConferenceBgUrl,
      "会見会場": PressConferenceBgUrl
    }
  }
};

export const DEFAULT_BLOGS: BlogItem[] = [
  {
    id: "sample-1",
    title: "機能説明：オフィスでの会話劇（上司と部下）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
会話ゲーム機能の紹介：オフィス編

【上司と部下】
【シーン】標準「ゲームスタート」
【登場人物】上司

上司: お疲れ様。ここでは、記事に書いたテキストから自動生成される会話ゲームの基本的な機能を説明するわ。
上司: 基本は「名前: セリフ」と書くこと。これだけで、自動的にキャラクターのアイコンや色が割り当てられるの。
上司: この画面のどこでもクリックすれば先に進むわ。試してみて。

【シーン】黒「背景とシーンの切り替え」
上司: 「【シーン】黒」と指定すれば、このように背景をカラーで塗りつぶすことができます。

【シーン】給湯室「画像の切り替えとテロップ」
上司: 「【シーン】給湯室」など、あらかじめ設定しておいたシーン名に変更すれば、背景画像をぱっと切り替えられるわ。
上司: このとき、「テロップ」のように括弧でくくった文字があれば、画面中央に演出付きで表示もできるのよ。

【登場人物】上司、部下
部下: お疲れ様です！……って、あれ？ いつもと背景が違いますね。それに僕も突然呼び出されて……。

上司: 「【登場人物】上司、部下」と指定することで、途中で新しいキャラクターを登場させることも可能というわけ。

部下: なるほど！最初は一人でしたが、複数人での会話も再現できるんですね！最大4人までなら、画面サイズに合わせて自動で重なりを抑えた配置に調整されるんでしたっけ。

上司: その通り。スマホの縦画面やPCの横画面に合わせて、最適なレイアウトで自動調整されるのよ。

部下: それは便利ですね！

上司: では、次のサンプルに行ってみましょうか。
【おわり】`
  },
  {
    id: "sample-2",
    title: "機能説明：大人数の会話劇（ファンタジー）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
会話ゲーム機能の紹介：ファンタジー編

【ファンタジー】
【登場人物】姫
【シーン】標準

姫: こちらのファンタジー編では、さらに大人数での機能をお見せしますわ。
姫: では、さっそく皆さんに集まってもらいましょうか。

【登場人物】姫、勇者、騎士、魔王
【シーン】王宮「全員集合！」

勇者: うおっ！いきなり王宮に呼び出されたぞ！

騎士: 姫様、ご無事ですか！……って、なぜ魔王までここに！？

魔王: ふっ、我を呼び出すとは、なかなか豪胆なシステムだな。

姫: 「【登場人物】姫、勇者、騎士、魔王」と指定すると、このように4人が一堂に会することができますの。
姫: スマホのような縦幅の狭い画面では、自動的に2列で重なって表示され、横幅が広い画面なら横に広がって表示される仕様ですわ。

勇者: おお、なるほど！狭いスマホだと、自動的に縮小されて全員が表示されるのか！賢いな！

魔王: うむ。それに、現在誰が喋っているかに応じて顔がハイライトされるから、誰のセリフかひと目で分かるぞ。

騎士: 「設定 (JSON)」タブからは、これらキャラクター達のアイコン画像やイメージカラーの設定内容を確認できます。

姫: さあ、ぜひあなただけのオリジナル会話劇を作ってみてくださいな！
【おわり】`
  },
  {
    id: "sample-3",
    title: "機能説明：複数の名前解決（異世界オーガニックカレー）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
会話機能の紹介：複数同時発話編

【異世界オーガニックカレー】
【シーン】標準「森の中のログカフェ」
【登場人物】由香里、佐賀里

由香里: ここでは応用編として、複数人が同時に喋る表現を紹介するわね。

佐賀里: あっ、それって名前のところに「由香里、佐賀里：」みたいに名前をカンマや中黒で並べるやつのこと？

由香里: そうよ。ちょっと異世界の2人を呼んでみましょうか。

【登場人物】由香里、佐賀里、ドヴェルグ、アル
【シーン】城下町「異世界のゲスト登場」

ドヴェルグ: ぬおっ！？……いきなり呼び出されたぞ！？

アル: にゃは！ここはどこにゃ？

由香里、佐賀里: ようこそ、オーガニックカフェへ！

アル: わぁっ！2人が同時に喋ったにゃ！

ドヴェルグ、アル: これなら、みんなの声が揃う場面も簡単に作れるというわけだな！

由香里: ええ、このように名前をまとめて書くことで、該当するキャラクター全員が同時にハイライトされるのよ。

佐賀里: ちなみに、プルダウンからこのサンプルを切り替えると、自動で本文が書き換わるから、何度もリセットして練習できるよ！

アル: それじゃあ、これで機能紹介は終わりだにゃ！みんな、ばいばーいにゃ！

由香里、佐賀里、ドヴェルグ、アル: レッツ、シナリオメイキング！
【おわり】`
  },
  {
    id: "sample-4",
    title: "機能説明：スポット機能（スポット）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
会話機能の紹介：スポット機能編

【異世界オーガニックカレー】
【シーン】標準「スポット機能のテスト」
【登場人物】由香里、佐賀里

由香里: ここでは、新しい演出「スポット機能」について説明するわね。

佐賀里: スポット機能？どんなふうになるの？

由香里: 百聞は一見にしかずよ。さっそくやってみるわ。
由香里: 【スポット】由香里

【スポット】由香里
由香里: こんな風に、指定したキャラクターが画面の中央に移動して、スポットライトが当たるのよ。

【スポット終了】
由香里: 「【スポット終了】」というタグを使うか……。

【スポット】佐賀里
佐賀里: うおっ！なんか私にスポットが当たった！

由香里: そう、こんな風に、別のキャラクターが話し始めた場合でも、自動的にスポット演出は解除されて元に戻る仕様になっているわ。

佐賀里: なるほど！ここぞという決め台詞や、キャラクターの単独アピールにぴったりな演出だね！

由香里: そういうこと。色々な場面で活用してみてね。
【おわり】`
  },
  {
    id: "sample-5",
    title: "新キャラクター紹介（マーリア・フェルナンダ）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
新キャラクター紹介

【異世界オーガニックカレー】
【シーン】カフェ
【登場人物】マーリア、フェルナンダ、オーガ
【スポット】マーリア

マーリア: ……ようこそ。私の名前はマーリア。フードの奥の素顔を、遂にお見せする時が来ました。

【スポット】フェルナンダ

フェルナンダ: はじめまして！わたし、フェルナンダ！可愛いって言ってもらえて嬉しいな！これからもよろしくね！

【スポット終了】

オーガ: オレサマ、オーガ！カワイイコ、オオイ！オレモ、ナカマニ、イレテクレ！

フェルナンダ: わあっ、大きなオーガさんだ！一緒に遊ぼうよ！

マーリア: ふふふ……賑やかになりそうですね。
【おわり】`
  },
  {
    id: "sample-6",
    title: "チキュウジン観察（カムとムニ）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
チキュウジンの不思議な生態

【カムとムニのチキュウジン観察】
【シーン】庭
【登場人物】カム、ムニ

カム: ムニ、見て！チキュウジンが不思議な箱を見つめてニヤニヤしてる！

ムニ: ほんとだ！あれは「スマフォ」っていうらしいよ。

カムとムニ: チキュウジンって不思議だね〜！
【おわり】`
  },
  {
    id: "sample-7",
    title: "機能説明：アイテムの表示と汎用アセット",
    category: "サンプル",
    description: "",
    content: `【タイトル】
アイテム表示機能の紹介

【異世界オーガニックカレー】
【シーン】カフェ
【登場人物】由香里、佐賀里

由香里: さて、新しい機能「アイテム」について説明するわ。

【アイテム】大剣

この「【アイテム】アイテム名」タグを使うと、画面の中央にアイテムを表示することができるの。
このように、説明文（話し手がいないテキスト）が続いている間は、アイテムは表示され続けるわ。

佐賀里: うおっ！いきなり凄い剣が出てきた！

由香里: そう、誰かが話し始めると、このようにアイテムは自動的に消える仕様になっているの。

佐賀里: なるほど、アイテムを見せながらの解説にぴったりだね。

【汎用】
【シーン】地平線
【登場人物】男性、女性

次に、汎用アセットについて。
シナリオ「汎用」を指定すると、このように汎用的な背景やキャラクターを使えるわ。
細かい指定なしで、単純なシルエットを使いたいときに便利ね。

【おわり】`
  },
  {
    id: "sample-8",
    title: "黒い森の魔法使い（ジーンとイシュー）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
黒い森の魔法使い

【黒い森の魔法使い】
【シーン】中世の田舎町
【登場人物】ジーン、イシュー

イシュー: ジーン様！見てください、街はこんなに賑やかですよ！

ジーン: ……うるさいな。人混みは嫌いだと言ったはずだ、イシュー。

イシュー: でも、森の中にずっと引きこもってたら身体に毒ですよ。たまにはお買い物もしないと！

ジーン: ふん……。とっとと用事を済ませて森へ帰るぞ。

【シーン】黒い森
イシュー: ええーっ、もう帰ってきちゃったんですか！？

ジーン: ここが一番落ち着く。……ほら、お前も座れ。

イシュー: もう、ジーン様ったら！

【おわり】`
  },
  {
    id: "sample-9",
    title: "ぬうぼうさん（ヒビキとサトシ）",
    category: "サンプル",
    description: "",
    content: `【タイトル】
ぬうぼうさん

【ぬうぼうさん】
【シーン】標準
【登場人物】ヒビキ

ヒビキ: ……今日も、学校では誰とも口をきかなかったな。
ヒビキ: 早く寝よう。明日もどうせ同じだ……。

【登場人物】ヒビキ、サトシ

サトシ: ……ヒビキ。まだ、起きてるんだ。

ヒビキ: ……っ！？　だ、誰だよ……お前……。

サトシ: サトシだよ。ほら、友達だろ。ずっと、ここにいたよ。

【おわり】`
  }
];
