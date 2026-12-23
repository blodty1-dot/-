extends Node
## Autoload GameData: профиль игрока, монеты, уникальные роботы, инвентарь
## оружия, брони и предметов и сохранение всего в user://save.json (FileAccess + JSON).
## Все сцены обращаются к данным через этот синглтон.

signal coins_changed(value: int)
signal robots_changed
signal active_robot_changed(robot_id: String)
signal inventory_changed

const SAVE_PATH := "user://save.json"
const START_COINS := 150
const EGG_COST := 25
const EGG_DUPLICATE_REFUND := 15
const MAX_LEVEL := 20

## Справочник брони: защита снижает входящий урон на долю protection.
const ARMOR_STATS := {
    "none": {"name": "Нет брони", "protection": 0.0, "price": 0},
    "light": {"name": "Лёгкая броня", "protection": 0.15, "price": 25},
    "medium": {"name": "Средняя броня", "protection": 0.30, "price": 60},
    "heavy": {"name": "Тяжёлая броня", "protection": 0.45, "price": 120},
}

## Справочник оружия: урон и перезарядка удара.
const WEAPON_STATS := {
    "fists": {"name": "Кулаки", "damage": 10.0, "cooldown": 0.8},
    "drill": {"name": "Дрель", "damage": 14.0, "cooldown": 0.5},
    "blade": {"name": "Клинок", "damage": 18.0, "cooldown": 0.9},
    "hammer": {"name": "Молот", "damage": 30.0, "cooldown": 1.5},
}

const ITEM_STATS := {
    "repair_kit": {
        "name": "Ремкомплект",
        "description": "Восстанавливает 40 HP выбранному роботу.",
        "heal": 40,
        "price": 30,
    },
    "energy_cell": {
        "name": "Энергоячейка",
        "description": "Восстанавливает 100 HP выбранному роботу.",
        "heal": 100,
        "price": 65,
    },
    "scrap": {
        "name": "Металлолом",
        "description": "Материал, который можно продать.",
        "heal": 0,
        "price": 15,
    },
}

## Точные шансы выпадения оружия из яйца (сумма = 1.0).
const EGG_ODDS := {
    "fists": 0.05,
    "drill": 0.30,
    "blade": 0.40,
    "hammer": 0.25,
}

const BOT_NAMES := ["Ржавый", "Гром", "Вольт", "Пиксель", "Дизель", "Искра", "Титан", "Шрапнель"]

var profile: Dictionary = {"name": "Игрок", "coins": START_COINS}
var robots: Array[Dictionary] = []
var active_robot_id: String = ""
var weapon_inventory: Array[String] = []
var armor_inventory: Array[String] = []
var item_inventory: Dictionary = {}
var arena_mode: String = "1v1"


func _ready() -> void:
    randomize()
    _setup_input()
    load_game()
    if robots.is_empty():
        var starter := create_robot("Спарки")
        robots.append(starter)
        active_robot_id = starter["id"]
        save_game()


## ---------- Ввод: регистрируем действия кодом, чтобы не зависеть от настроек проекта ----------

func _setup_input() -> void:
    _add_key_action("move_forward", KEY_W)
    _add_key_action("move_back", KEY_S)
    _add_key_action("move_left", KEY_A)
    _add_key_action("move_right", KEY_D)
    _add_key_action("block", KEY_F)
    _add_key_action("interact", KEY_E)
    if not InputMap.has_action("attack"):
        InputMap.add_action("attack")
        var mouse := InputEventMouseButton.new()
        mouse.button_index = MOUSE_BUTTON_LEFT
        InputMap.action_add_event("attack", mouse)


func _add_key_action(action: String, key: Key) -> void:
    if InputMap.has_action(action):
        return
    InputMap.add_action(action)
    var event := InputEventKey.new()
    event.physical_keycode = key
    InputMap.action_add_event(action, event)


## ---------- Роботы ----------

## Создаёт словарь нового робота с уникальным id (UUID).
func create_robot(robot_name: String) -> Dictionary:
    return {
        "id": generate_uuid(),
        "name": robot_name,
        "level": 1,
        "hp": 100,
        "max_hp": 100,
        "armor": "none",
        "weapon": "fists",
    }


## Генерирует UUID версии 4 (строка вида 550e8400-e29b-41d4-a716-446655440000).
func generate_uuid() -> String:
    var bytes := PackedByteArray()
    var crypto := Crypto.new()
    bytes = crypto.generate_random_bytes(16)
    if bytes.size() != 16:
        bytes.resize(16)
        for i in range(16):
            bytes[i] = randi_range(0, 255)
    bytes[6] = (bytes[6] & 0x0F) | 0x40
    bytes[8] = (bytes[8] & 0x3F) | 0x80
    var hex: String = bytes.hex_encode()
    return "%s-%s-%s-%s-%s" % [
        hex.substr(0, 8), hex.substr(8, 4), hex.substr(12, 4),
        hex.substr(16, 4), hex.substr(20, 12)
    ]


func normalize_robot(raw_robot: Dictionary) -> Dictionary:
    var robot := raw_robot.duplicate(true)
    var robot_id := String(robot.get("id", ""))
    if robot_id.is_empty():
        robot_id = generate_uuid()
    var level := clampi(int(robot.get("level", 1)), 1, MAX_LEVEL)
    var max_hp := maxi(20, int(robot.get("max_hp", 100)))
    var hp := clampi(int(robot.get("hp", max_hp)), 1, max_hp)
    var armor := String(robot.get("armor", "none"))
    if not ARMOR_STATS.has(armor):
        armor = "none"
    var weapon := String(robot.get("weapon", "fists"))
    if not WEAPON_STATS.has(weapon):
        weapon = "fists"
    return {
        "id": robot_id,
        "name": String(robot.get("name", "Робот")),
        "level": level,
        "hp": hp,
        "max_hp": max_hp,
        "armor": armor,
        "weapon": weapon,
    }


func get_robot_by_id(robot_id: String) -> Dictionary:
    for robot: Dictionary in robots:
        if String(robot["id"]) == robot_id:
            return robot
    return {}


func get_active_robot() -> Dictionary:
    return get_robot_by_id(active_robot_id)


func set_active_robot(robot_id: String) -> void:
    if get_robot_by_id(robot_id).is_empty():
        return
    active_robot_id = robot_id
    save_game()
    active_robot_changed.emit(robot_id)


## Генерирует данные бота ИИ (союзника или врага) вокруг уровня игрока.
func generate_bot_data(base_level: int, ally: bool) -> Dictionary:
    var level := clampi(base_level + randi_range(-1, 1), 1, MAX_LEVEL)
    var weapons: Array = ["fists", "drill", "blade"]
    var armors: Array = ["none", "light", "light", "medium"]
    var bot := create_robot(String(BOT_NAMES.pick_random()))
    bot["level"] = level
    bot["max_hp"] = 80 + 20 * level
    bot["hp"] = int(bot["max_hp"])
    bot["weapon"] = String(weapons.pick_random())
    bot["armor"] = String(armors.pick_random())
    if ally:
        bot["name"] = "Союзник " + String(bot["name"])
    return bot


func add_test_robot() -> void:
    var names: Array = ["Болтик", "Гайка", "Стружка", "Поршень", "Клёпка"]
    robots.append(create_robot(String(names.pick_random())))
    save_game()
    robots_changed.emit()


## ---------- Монеты ----------

func add_coins(amount: int) -> void:
    profile["coins"] = maxi(0, int(profile.get("coins", 0)) + amount)
    save_game()
    coins_changed.emit(int(profile["coins"]))


func try_spend_coins(amount: int) -> bool:
    if amount < 0:
        return false
    var current := int(profile.get("coins", 0))
    if current < amount:
        return false
    profile["coins"] = current - amount
    save_game()
    coins_changed.emit(int(profile["coins"]))
    return true


## ---------- Прокачка ----------

func upgrade_level(robot_id: String) -> String:
    var robot := get_robot_by_id(robot_id)
    if robot.is_empty():
        return "Робот не найден"
    var level := int(robot["level"])
    if level >= MAX_LEVEL:
        return "Достигнут максимальный уровень"
    var cost := 50 * level
    if not try_spend_coins(cost):
        return "Не хватает монет: нужно %d" % cost
    robot["level"] = level + 1
    robot["max_hp"] = int(robot["max_hp"]) + 10
    robot["hp"] = int(robot["max_hp"])
    save_game()
    robots_changed.emit()
    return "ok"


func upgrade_hp(robot_id: String) -> String:
    var robot := get_robot_by_id(robot_id)
    if robot.is_empty():
        return "Робот не найден"
    var cost := 40 * int(robot["level"])
    if not try_spend_coins(cost):
        return "Не хватает монет: нужно %d" % cost
    robot["max_hp"] = int(robot["max_hp"]) + 20
    robot["hp"] = int(robot["max_hp"])
    save_game()
    robots_changed.emit()
    return "ok"


func equip_armor(robot_id: String, armor_key: String) -> String:
    var robot := get_robot_by_id(robot_id)
    if robot.is_empty():
        return "Робот не найден"
    if not ARMOR_STATS.has(armor_key):
        return "Неизвестная броня"
    if not has_armor(armor_key):
        return "Этой брони нет в инвентаре"
    robot["armor"] = armor_key
    save_game()
    robots_changed.emit()
    return "ok"


func equip_weapon(robot_id: String, weapon_key: String) -> String:
    var robot := get_robot_by_id(robot_id)
    if robot.is_empty():
        return "Робот не найден"
    if not WEAPON_STATS.has(weapon_key):
        return "Неизвестное оружие"
    if not has_weapon(weapon_key):
        return "Этого оружия нет в инвентаре"
    robot["weapon"] = weapon_key
    save_game()
    robots_changed.emit()
    return "ok"


func has_weapon(weapon_key: String) -> bool:
    return weapon_key == "fists" or weapon_inventory.has(weapon_key)


func has_armor(armor_key: String) -> bool:
    return armor_key == "none" or armor_inventory.has(armor_key)


func add_weapon_to_inventory(weapon_key: String) -> bool:
    if not WEAPON_STATS.has(weapon_key) or weapon_key == "fists":
        return false
    if weapon_inventory.has(weapon_key):
        return false
    weapon_inventory.append(weapon_key)
    save_game()
    inventory_changed.emit()
    return true


func add_armor_to_inventory(armor_key: String) -> bool:
    if not ARMOR_STATS.has(armor_key) or armor_key == "none":
        return false
    if armor_inventory.has(armor_key):
        return false
    armor_inventory.append(armor_key)
    save_game()
    inventory_changed.emit()
    return true


func add_item(item_id: String, count: int = 1) -> bool:
    if not ITEM_STATS.has(item_id) or count <= 0:
        return false
    item_inventory[item_id] = get_item_count(item_id) + count
    save_game()
    inventory_changed.emit()
    return true


func get_item_count(item_id: String) -> int:
    return int(item_inventory.get(item_id, 0))


func remove_item(item_id: String, count: int = 1) -> bool:
    if count <= 0 or get_item_count(item_id) < count:
        return false
    var left := get_item_count(item_id) - count
    if left <= 0:
        item_inventory.erase(item_id)
    else:
        item_inventory[item_id] = left
    save_game()
    inventory_changed.emit()
    return true


func buy_armor(armor_key: String) -> String:
    if not ARMOR_STATS.has(armor_key) or armor_key == "none":
        return "Неизвестная броня"
    if has_armor(armor_key):
        return "Эта броня уже есть в инвентаре"
    var price := int(ARMOR_STATS[armor_key].get("price", 0))
    var current := int(profile.get("coins", 0))
    if current < price:
        return "Не хватает монет: нужно %d" % price
    profile["coins"] = current - price
    armor_inventory.append(armor_key)
    save_game()
    coins_changed.emit(int(profile["coins"]))
    inventory_changed.emit()
    return "ok"


func buy_item(item_id: String, count: int = 1) -> String:
    if not ITEM_STATS.has(item_id) or count <= 0:
        return "Неизвестный предмет"
    var total_price := int(ITEM_STATS[item_id].get("price", 0)) * count
    var current := int(profile.get("coins", 0))
    if current < total_price:
        return "Не хватает монет: нужно %d" % total_price
    profile["coins"] = current - total_price
    item_inventory[item_id] = get_item_count(item_id) + count
    save_game()
    coins_changed.emit(int(profile["coins"]))
    inventory_changed.emit()
    return "ok"


func sell_item(item_id: String, count: int = 1) -> String:
    if not ITEM_STATS.has(item_id):
        return "Неизвестный предмет"
    if count <= 0 or get_item_count(item_id) < count:
        return "Недостаточно предметов"
    var total_price := int(ITEM_STATS[item_id].get("price", 0)) * count
    var left := get_item_count(item_id) - count
    if left <= 0:
        item_inventory.erase(item_id)
    else:
        item_inventory[item_id] = left
    profile["coins"] = int(profile.get("coins", 0)) + total_price
    save_game()
    coins_changed.emit(int(profile["coins"]))
    inventory_changed.emit()
    return "ok"


func use_item_on_robot(item_id: String, robot_id: String) -> String:
    if not ITEM_STATS.has(item_id):
        return "Неизвестный предмет"
    if get_item_count(item_id) <= 0:
        return "Предмета нет в инвентаре"
    var heal := int(ITEM_STATS[item_id].get("heal", 0))
    if heal <= 0:
        return "Этот предмет нельзя использовать для лечения"
    var robot := get_robot_by_id(robot_id)
    if robot.is_empty():
        return "Робот не найден"
    var max_hp := int(robot["max_hp"])
    var hp := int(robot["hp"])
    if hp >= max_hp:
        return "У робота уже полное здоровье"
    robot["hp"] = mini(max_hp, hp + heal)
    var left := get_item_count(item_id) - 1
    if left <= 0:
        item_inventory.erase(item_id)
    else:
        item_inventory[item_id] = left
    save_game()
    robots_changed.emit()
    inventory_changed.emit()
    return "ok"


func get_inventory_snapshot() -> Dictionary:
    return {
        "weapons": weapon_inventory.duplicate(),
        "armors": armor_inventory.duplicate(),
        "items": item_inventory.duplicate(true),
    }


## ---------- Яйца с оружием ----------

func roll_egg_weapon() -> String:
    var roll := randf()
    var accumulated := 0.0
    for weapon: String in EGG_ODDS:
        accumulated += float(EGG_ODDS[weapon])
        if roll <= accumulated:
            return weapon
    return "hammer"


func open_egg() -> Dictionary:
    if not try_spend_coins(EGG_COST):
        return {"ok": false, "weapon": "", "duplicate": false, "reason": "Не хватает монет: нужно %d" % EGG_COST}
    var weapon := roll_egg_weapon()
    var duplicate := weapon == "fists" or weapon_inventory.has(weapon)
    if not duplicate:
        weapon_inventory.append(weapon)
    else:
        profile["coins"] = int(profile.get("coins", 0)) + EGG_DUPLICATE_REFUND
    save_game()
    coins_changed.emit(int(profile["coins"]))
    inventory_changed.emit()
    return {"ok": true, "weapon": weapon, "duplicate": duplicate, "reason": ""}


## ---------- Продажа ----------

func sell_price(robot: Dictionary) -> int:
    return 30 + 25 * int(robot["level"])


## Продажа неактивного робота: проверяем, что он не выбран и не последний.
func sell_robot(robot_id: String) -> String:
    var robot := get_robot_by_id(robot_id)
    if robot.is_empty():
        return "Ошибка: робот не найден"
    if robot_id == active_robot_id:
        return "Нельзя продать выбранного (активного) робота"
    if robots.size() <= 1:
        return "Нельзя продать последнего робота"
    var index := -1
    for i in range(robots.size()):
        if String(robots[i]["id"]) == robot_id:
            index = i
            break
    if index == -1:
        return "Ошибка: робот не найден"
    var price := sell_price(robot)
    robots.remove_at(index)
    save_game()
    add_coins(price)
    robots_changed.emit()
    return "ok"


## ---------- Обмен (Trade) ----------

## Атомарная передача: убирает своего робота и добавляет робота партнёра
## в одной функции, БЕЗ await между удалением и добавлением.
func trade_robot(my_robot_id: String, incoming_robot: Dictionary) -> String:
    var index := -1
    for i in range(robots.size()):
        if String(robots[i]["id"]) == my_robot_id:
            index = i
            break
    if index == -1:
        return "Ошибка: робот не найден"
    if my_robot_id == active_robot_id:
        return "Нельзя обменять выбранного (активного) робота"
    if robots.size() <= 1:
        return "Нельзя обменять последнего робота"
    if incoming_robot.is_empty() or not incoming_robot.has("id"):
        return "Ошибка: робот партнёра некорректен"
    var normalized := normalize_robot(incoming_robot)
    for existing: Dictionary in robots:
        if String(existing["id"]) == String(normalized["id"]):
            return "Ошибка: робот с таким ID уже есть у игрока"
    var traded_armor := String(normalized["armor"])
    if traded_armor != "none" and not armor_inventory.has(traded_armor):
        armor_inventory.append(traded_armor)
    var traded_weapon := String(normalized["weapon"])
    if traded_weapon != "fists" and not weapon_inventory.has(traded_weapon):
        weapon_inventory.append(traded_weapon)
    robots.remove_at(index)
    robots.append(normalized)
    save_game()
    robots_changed.emit()
    return "ok"


## ---------- Сохранение ----------

func save_game() -> void:
    var data := {
        "profile": profile,
        "robots": robots,
        "active_robot_id": active_robot_id,
        "weapon_inventory": weapon_inventory,
        "armor_inventory": armor_inventory,
        "item_inventory": item_inventory,
    }
    var file := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
    if file == null:
        push_error("GameData: не удалось открыть файл сохранения: %s" % SAVE_PATH)
        return
    file.store_string(JSON.stringify(data, "\t"))
    file.close()


func load_game() -> void:
    weapon_inventory.clear()
    armor_inventory.clear()
    item_inventory.clear()
    if not FileAccess.file_exists(SAVE_PATH):
        return
    var file := FileAccess.open(SAVE_PATH, FileAccess.READ)
    if file == null:
        return
    var text := file.get_as_text()
    file.close()
    var parsed: Variant = JSON.parse_string(text)
    if typeof(parsed) != TYPE_DICTIONARY:
        push_warning("GameData: сохранение повреждено, начинаем с чистого профиля.")
        return
    var data: Dictionary = parsed

    var raw_profile: Variant = data.get("profile", {})
    if typeof(raw_profile) == TYPE_DICTIONARY:
        var loaded_profile: Dictionary = raw_profile
        profile = loaded_profile
    else:
        profile = {"name": "Игрок", "coins": START_COINS}
    profile["name"] = String(profile.get("name", "Игрок"))
    profile["coins"] = maxi(0, int(profile.get("coins", START_COINS)))

    var typed_robots: Array[Dictionary] = []
    var raw_robots: Variant = data.get("robots", [])
    if typeof(raw_robots) == TYPE_ARRAY:
        for entry: Variant in raw_robots:
            if typeof(entry) != TYPE_DICTIONARY:
                continue
            var robot := normalize_robot(entry)
            var robot_id := String(robot["id"])
            for existing: Dictionary in typed_robots:
                if String(existing["id"]) == robot_id:
                    robot["id"] = generate_uuid()
                    break
            typed_robots.append(robot)
    robots = typed_robots

    var typed_weapons: Array[String] = []
    var raw_weapons: Variant = data.get("weapon_inventory", [])
    if typeof(raw_weapons) == TYPE_ARRAY:
        for item: Variant in raw_weapons:
            if typeof(item) != TYPE_STRING:
                continue
            var weapon_key := String(item)
            if WEAPON_STATS.has(weapon_key) and weapon_key != "fists" and not typed_weapons.has(weapon_key):
                typed_weapons.append(weapon_key)
    weapon_inventory = typed_weapons

    var typed_armors: Array[String] = []
    var raw_armors: Variant = data.get("armor_inventory", [])
    if typeof(raw_armors) == TYPE_ARRAY:
        for item: Variant in raw_armors:
            if typeof(item) != TYPE_STRING:
                continue
            var armor_key := String(item)
            if ARMOR_STATS.has(armor_key) and armor_key != "none" and not typed_armors.has(armor_key):
                typed_armors.append(armor_key)
    armor_inventory = typed_armors

    var typed_items: Dictionary = {}
    var raw_items: Variant = data.get("item_inventory", {})
    if typeof(raw_items) == TYPE_DICTIONARY:
        for item_key: Variant in raw_items.keys():
            var item_id := String(item_key)
            var count := int(raw_items[item_key])
            if ITEM_STATS.has(item_id) and count > 0:
                typed_items[item_id] = count
    item_inventory = typed_items

    for robot: Dictionary in robots:
        var armor_key := String(robot["armor"])
        if armor_key != "none" and not armor_inventory.has(armor_key):
            armor_inventory.append(armor_key)
        var weapon_key := String(robot["weapon"])
        if weapon_key != "fists" and not weapon_inventory.has(weapon_key):
            weapon_inventory.append(weapon_key)

    active_robot_id = String(data.get("active_robot_id", ""))
    if get_robot_by_id(active_robot_id).is_empty() and not robots.is_empty():
        active_robot_id = String(robots[0]["id"])


## ---------- Помощники интерфейса ----------

func make_label(text: String, font_size: int = 18, color: Color = Color.WHITE) -> Label:
    var label := Label.new()
    label.text = text
    label.add_theme_font_size_override("font_size", font_size)
    label.add_theme_color_override("font_color", color)
    label.add_theme_color_override("font_outline_color", Color(0.02, 0.03, 0.06, 0.85))
    label.add_theme_constant_override("outline_size", 2)
    label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    label.mouse_filter = Control.MOUSE_FILTER_IGNORE
    return label


func make_button(text: String, font_size: int = 16) -> Button:
    var button := Button.new()
    button.text = text
    button.add_theme_font_size_override("font_size", font_size)
    button.custom_minimum_size = Vector2(0, 46)
    button.add_theme_color_override("font_color", Color(0.88, 0.94, 1.0))
    button.add_theme_color_override("font_hover_color", Color.WHITE)
    button.add_theme_color_override("font_pressed_color", Color(0.65, 0.9, 1.0))
    button.add_theme_color_override("font_disabled_color", Color(0.42, 0.47, 0.55))

    var normal := StyleBoxFlat.new()
    normal.bg_color = Color(0.10, 0.16, 0.25)
    normal.border_color = Color(0.25, 0.48, 0.65)
    normal.set_border_width_all(1)
    normal.set_corner_radius_all(8)
    button.add_theme_stylebox_override("normal", normal)

    var hover := normal.duplicate() as StyleBoxFlat
    hover.bg_color = Color(0.16, 0.30, 0.43)
    hover.border_color = Color(0.40, 0.85, 1.0)
    button.add_theme_stylebox_override("hover", hover)

    var pressed := normal.duplicate() as StyleBoxFlat
    pressed.bg_color = Color(0.07, 0.24, 0.34)
    pressed.border_color = Color(0.50, 0.95, 1.0)
    button.add_theme_stylebox_override("pressed", pressed)

    var disabled := normal.duplicate() as StyleBoxFlat
    disabled.bg_color = Color(0.09, 0.11, 0.15)
    disabled.border_color = Color(0.20, 0.23, 0.29)
    button.add_theme_stylebox_override("disabled", disabled)
    return button


func make_icon_button(text: String, icon_path: String, font_size: int = 16) -> Button:
    var button := make_button(text, font_size)
    var texture := load(icon_path) as Texture2D
    if texture != null:
        button.icon = texture
        button.add_theme_constant_override("icon_max_width", 26)
        button.add_theme_constant_override("h_separation", 10)
    return button


func make_icon(icon_path: String, icon_size: int = 32) -> TextureRect:
    var icon := TextureRect.new()
    icon.texture = load(icon_path) as Texture2D
    icon.custom_minimum_size = Vector2(icon_size, icon_size)
    icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
    icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
    icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
    return icon


## Тёмный фон + прокручиваемый контейнер. Возвращает VBox для контента страницы.
func build_page_background(root: Control) -> VBoxContainer:
    var background := TextureRect.new()
    background.texture = load("res://assets/textures/ui_background.png") as Texture2D
    background.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
    background.stretch_mode = TextureRect.STRETCH_TILE
    background.texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
    background.set_anchors_preset(Control.PRESET_FULL_RECT)
    background.mouse_filter = Control.MOUSE_FILTER_IGNORE
    root.add_child(background)

    var shade := ColorRect.new()
    shade.color = Color(0.035, 0.05, 0.09, 0.86)
    shade.set_anchors_preset(Control.PRESET_FULL_RECT)
    shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
    root.add_child(shade)

    var scroll := ScrollContainer.new()
    scroll.set_anchors_preset(Control.PRESET_FULL_RECT)
    scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
    root.add_child(scroll)

    var margins := MarginContainer.new()
    margins.add_theme_constant_override("margin_left", 60)
    margins.add_theme_constant_override("margin_right", 60)
    margins.add_theme_constant_override("margin_top", 30)
    margins.add_theme_constant_override("margin_bottom", 30)
    margins.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    margins.size_flags_vertical = Control.SIZE_EXPAND_FILL
    scroll.add_child(margins)

    var content := VBoxContainer.new()
    content.add_theme_constant_override("separation", 10)
    content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    margins.add_child(content)
    return content
