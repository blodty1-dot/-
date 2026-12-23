extends Node
## Autoload GameData: профиль игрока, монеты, уникальные роботы, инвентарь
## оружия и сохранение всего в user://save.json (FileAccess + JSON).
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
    "none": {"name": "Нет брони", "protection": 0.0},
    "light": {"name": "Лёгкая броня", "protection": 0.15},
    "medium": {"name": "Средняя броня", "protection": 0.30},
    "heavy": {"name": "Тяжёлая броня", "protection": 0.45},
}

## Справочник оружия: урон и перезарядка удара.
const WEAPON_STATS := {
    "fists": {"name": "Кулаки", "damage": 10.0, "cooldown": 0.8},
    "drill": {"name": "Дрель", "damage": 14.0, "cooldown": 0.5},
    "blade": {"name": "Клинок", "damage": 18.0, "cooldown": 0.9},
    "hammer": {"name": "Молот", "damage": 30.0, "cooldown": 1.5},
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
    var bytes := PackedByteArray.new()
    bytes.resize(16)
    for i in range(16):
        bytes[i] = randi() % 256
    bytes[6] = (bytes[6] & 0x0F) | 0x40
    bytes[8] = (bytes[8] & 0x3F) | 0x80
    var hex := bytes.hex_encode()
    return "%s-%s-%s-%s-%s" % [
        hex.substr(0, 8), hex.substr(8, 4), hex.substr(12, 4),
        hex.substr(16, 4), hex.substr(20, 12)
    ]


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
    profile["coins"] = int(profile.get("coins", 0)) + amount
    save_game()
    coins_changed.emit(int(profile["coins"]))


func try_spend_coins(amount: int) -> bool:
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
    if weapon_key != "fists" and not weapon_inventory.has(weapon_key):
        return "Этого оружия нет в инвентаре"
    robot["weapon"] = weapon_key
    save_game()
    robots_changed.emit()
    return "ok"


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
    var duplicate := weapon_inventory.has(weapon)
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
    robots.remove_at(index)
    robots.append(incoming_robot)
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
    }
    var file := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
    if file == null:
        push_error("GameData: не удалось открыть файл сохранения: %s" % SAVE_PATH)
        return
    file.store_string(JSON.stringify(data, "\t"))
    file.close()


func load_game() -> void:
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

    profile = data.get("profile", {"name": "Игрок", "coins": START_COINS})
    profile["coins"] = int(profile.get("coins", START_COINS))

    var typed_robots: Array[Dictionary] = []
    var raw_robots: Variant = data.get("robots", [])
    for entry: Variant in raw_robots:
        if typeof(entry) == TYPE_DICTIONARY:
            var robot: Dictionary = entry
            robot["level"] = int(robot.get("level", 1))
            robot["hp"] = int(robot.get("hp", 100))
            robot["max_hp"] = int(robot.get("max_hp", 100))
            if not ARMOR_STATS.has(String(robot.get("armor", "none"))):
                robot["armor"] = "none"
            if not WEAPON_STATS.has(String(robot.get("weapon", "fists"))):
                robot["weapon"] = "fists"
            typed_robots.append(robot)
    robots = typed_robots

    var typed_inventory: Array[String] = []
    var raw_inventory: Variant = data.get("weapon_inventory", [])
    for item: Variant in raw_inventory:
        if typeof(item) == TYPE_STRING and WEAPON_STATS.has(String(item)):
            typed_inventory.append(String(item))
    weapon_inventory = typed_inventory

    active_robot_id = String(data.get("active_robot_id", ""))
    if get_robot_by_id(active_robot_id).is_empty() and not robots.is_empty():
        active_robot_id = String(robots[0]["id"])


## ---------- Помощники интерфейса ----------

func make_label(text: String, font_size: int = 18, color: Color = Color.WHITE) -> Label:
    var label := Label.new()
    label.text = text
    label.add_theme_font_size_override("font_size", font_size)
    label.add_theme_color_override("font_color", color)
    label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    label.mouse_filter = Control.MOUSE_FILTER_IGNORE
    return label


func make_button(text: String, font_size: int = 16) -> Button:
    var button := Button.new()
    button.text = text
    button.add_theme_font_size_override("font_size", font_size)
    button.custom_minimum_size = Vector2(0, 42)
    return button


## Тёмный фон + прокручиваемый контейнер. Возвращает VBox для контента страницы.
func build_page_background(root: Control) -> VBoxContainer:
    var background := ColorRect.new()
    background.color = Color(0.09, 0.10, 0.13)
    background.set_anchors_preset(Control.PRESET_FULL_RECT)
    background.mouse_filter = Control.MOUSE_FILTER_IGNORE
    root.add_child(background)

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
    margins.add_child(content)
    return content
