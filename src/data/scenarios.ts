/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * (Triggering sync for GitHub deployment)
 */

import { ScenarioConfig, BlogItem } from '../types';
import FemaleBossUrl from '../assets/images/anime_female_boss_1781746518604.jpg';
import MaleSubordinateUrl from '../assets/images/anime_male_subordinate_1781746532145.jpg';
import AiLaptopPcUrl from '../assets/images/ai_laptop_pc_1797472492050.jpg';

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

import FuneralHallBgUrl from '../assets/images/funeral_hall_bg_1797598341248.jpg';
import DoodleWizardSketchUrl from '../assets/images/sloppy_howl_boy_1797598602943.jpg';
import DoodleHatterSketchUrl from '../assets/images/sloppy_sophie_doodle_1797598566706.jpg';
import AlpineGrandpaCensoredUrl from '../assets/images/alpine_grandpa_censored_1797598342548.jpg';
import AnimeBuddhistMonkUrl from '../assets/images/anime_buddhist_monk_1797598342951.jpg';
import NichijoBuchoUrl from '../assets/images/nichijo_bucho_manager.jpg';
import NichijoTanakaUrl from '../assets/images/nichijo_tanaka_employee.jpg';
import NichijoItemKanUrl from '../assets/images/nichijo_item_kan.jpg';

import GoldBokuPortraitUrl from '../assets/images/gold_boku_portrait_1797599295104.jpg';
import GoldKanojoPortraitUrl from '../assets/images/gold_kanojo_portrait_1797599298305.jpg';
import GoldHahaPortraitUrl from '../assets/images/gold_haha_portrait_1797599297208.jpg';
import GoldMorningToiletUrl from '../assets/images/gold_morning_toilet_1797599298450.jpg';
import GoldGardenBucketsUrl from '../assets/images/gold_garden_buckets_1797599301927.jpg';
import GoldLuxuryConfinementUrl from '../assets/images/gold_luxury_confinement_1797599299994.jpg';
import GoldNightHeadlightsUrl from '../assets/images/gold_night_headlights_1797600455332.jpg';
import GoldNightReunionUrl from '../assets/images/gold_night_reunion_1797600453824.jpg';
import GoldFlowerGardenUrl from '../assets/images/gold_flower_garden_1797600454214.jpg';
import GoldKanojoRoomUrl from '../assets/images/gold_kanojo_room_1797602467868.jpg';
import GoldDarkCountryRoadUrl from '../assets/images/gold_dark_country_road_1797602471582.jpg';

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
    },
    items: {
      "パソコン": {
        key: "パソコン",
        name: "パソコン",
        imageUrl: AiLaptopPcUrl
      }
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
  "異世界オーガニックカフェ": {
    id: "異世界オーガニックカフェ",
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
  },
  "日常ガチャ": {
    id: "日常ガチャ",
    themeColor: "slate",
    characters: {
      "ハウル": {
        key: "ハウル",
        displayName: "ハウル",
        avatarUrl: DoodleWizardSketchUrl,
        color: "#0ea5e9", // sky-500
        position: "left"
      },
      "ソフィー": {
        key: "ソフィー",
        displayName: "ソフィー",
        avatarUrl: DoodleHatterSketchUrl,
        color: "#ec4899", // pink-500
        position: "right"
      },
      "おんじ": {
        key: "おんじ",
        displayName: "おんじ",
        avatarUrl: AlpineGrandpaCensoredUrl,
        color: "#d97706", // amber-600
        position: "left"
      },
      "おぼうさん": {
        key: "おぼうさん",
        displayName: "おぼうさん",
        avatarUrl: AnimeBuddhistMonkUrl,
        color: "#78716c", // stone-500
        position: "right"
      },
      "部長": {
        key: "部長",
        displayName: "部長",
        avatarUrl: NichijoBuchoUrl,
        color: "#334155", // slate-700
        position: "left"
      },
      "田中君": {
        key: "田中君",
        displayName: "田中君",
        avatarUrl: NichijoTanakaUrl,
        color: "#64748b", // slate-500
        position: "right"
      }
    },
    scenes: {
      "標準": AnimeHorizonBgUrl,
      "葬式会場": FuneralHallBgUrl
    },
    items: {
      "完": {
        key: "完",
        name: "完",
        imageUrl: NichijoItemKanUrl
      }
    }
  },
  "金のうんこ": {
    id: "金のうんこ",
    themeColor: "amber",
    characters: {
      "僕": {
        key: "僕",
        displayName: "僕",
        avatarUrl: GoldBokuPortraitUrl,
        color: "#2563eb", // blue-600
        position: "left"
      },
      "彼女": {
        key: "彼女",
        displayName: "彼女",
        avatarUrl: GoldKanojoPortraitUrl,
        color: "#16a34a", // green-600
        position: "right"
      },
      "母": {
        key: "母",
        displayName: "母",
        avatarUrl: GoldHahaPortraitUrl,
        color: "#dc2626", // red-600
        position: "right"
      }
    },
    scenes: {
      "標準": GoldMorningToiletUrl,
      "異変の朝": GoldMorningToiletUrl,
      "庭のバケツ": GoldGardenBucketsUrl,
      "監禁と豪華な夕食": GoldLuxuryConfinementUrl,
      "夜の田舎道とヘッドライト": GoldNightHeadlightsUrl,
      "夜道の再会": GoldNightReunionUrl,
      "金色の花が咲く庭": GoldFlowerGardenUrl,
      "彼女の家": GoldKanojoRoomUrl,
      "夜道（再会前）": GoldDarkCountryRoadUrl
    }
  }
};

export const DEFAULT_BLOGS: BlogItem[] = [
  {
    id: "sample-1",
    title: "操作説明",
    category: "ガイド",
    description: "",
    content: `【タイトル】
操作説明

【上司と部下】
【シーン】標準
【登場人物】上司、部下

上司: 脚本家になることにしたの
部下: 脚本家に？
上司: そして大ヒットドラマを手掛けて一儲けするの
部下: なにか嫌なことあったんですか？
上司: べべ別にないわよ何にも。ただ、天才的にも画期的なシステムを産み出してしまっただけ
部下: 画期的なシステム
上司: それがこれ、ビジュノベ（VisuNov）よ！
部下: すっごい通販臭い！
上司: これを使えば誰でもビジュアルノベルが作れてしまう超！画期的なシステムなの！
部下: ほほう
上司: 基本的にはブログに専用の書式で書くだけ！
部下: それだけ？
上司: それだけ！ただし、冒頭に【上司と部下】などとアセット名とタイトルを入れておくの
部下: それでアセットとタイトルが読み込まれるんですね
上司: 【シーン】オフィス、などとアセットに設定されたシーンを入れると背景が表示されるわ。【シーン】黒、と書いて真っ黒な背景にすることも可能よ
部下: 簡単ですね
上司: そして会話劇に登場する人物をアセットから【登場人物】上司、部下、と並べて書けば準備は完了。あとは上司：◯◯、部下：◯◯、と記入するだけで会話劇が進んで、行頭何もなしで文だけ書けばナレーション扱いになるわ
部下: あ、じゃあ中身だけで見れば殆ど普通のブログと変わらないですね
上司: その通り！それがこのビジュノベのすごいところよ！
部下: 表情とかは？
上司: …
部下: 画面が振動したりとか
上司: …
部下: …ないんですね
上司: そういうのは暇な人が足せばいいと思うの
部下: 言い方
上司: シーンや登場人物は途中で何度でも変更可能よ！
【シーン】黒
【登場人物】部下
部下: 先輩？先輩？
ふふふ。心細いでしょう
部下: むっちゃ怖いんですけど！
【シーン】給湯室
【登場人物】上司、部下
【スポット】上司
上司: 【スポット】人物、というタグでスポット表示も可能よ！
部下: 突然でましたね！
上司: どう？機能はあまりないけど、凄くシンプルなのがウリよ！
部下: よく出来てますね。先輩1人で作ったんですか？
上司: AIよ！
部下: AI！今っぽい！
【アイテム】パソコン
AIが得意なパソコンだよ
上司: この様に！【アイテム】◯◯、とすればアイテムも表示できるの
部下: あ、このパソコンがAIのイメージですね
上司: そして最後に【おわり】を置けば、そこまでを読んで終了よ
部下: なるほどー。よく出来てますねー
上司: え？なんて？
部下: よく出来てますねー
上司: そうなのよ！
部下: （わざと聞き返したな）ま、AIですけどね。
上司: あとねあとね、複数のアセットをまたぐこともできるの！
部下: 聞き流したな
【シーン】（ファンタジー）標準
【登場人物】（ファンタジー）姫、部下
姫：こんなファンタジー世界の冒険も！
部下：わぁ！
【シーン】（汎用）標準
【登場人物】（汎用）女性、部下
女性：なにいたちの夜風のアドベンチャーも！
部下：おお！
【シーン】オフィス
【登場人物】上司、部下
上司: 自由自在ってわけ！
部下: びっくりした！
上司: 気になった貴方は早速、カスタマイズ仕放題の基本コードをゲットしてね！
部下: やっぱり通販臭い！

【おわり】`
  }
];
