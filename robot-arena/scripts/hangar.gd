extends Control
## Ангар: прокачка уровня/HP активного робота, смена видимой брони, надевание
## оружия из инвентаря, продажа неактивных роботов, тестовый робот.

var armed_sell_id: String = ""
var status_message: String = ""


func _ready() -> void:
    _rebuild()


func _rebuild() -> void:
    for child in get_children():
        remove_child(child)
        child.queue_free()

    var content := GameData.build_page_background(self)

    var header := HBoxContainer.new()
    header.alignment = BoxContainer.ALIGNMENT_CENTER
    header.add_theme_constant_override("separation", 12)
    content.add_child(header)
    header.add_child(GameData.make_icon("res://assets/icons/wrench.png", 44))
    var title := GameData.make_label("АНГАР", 36)
    title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    title.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
    header.add_child(title)

    var coins_label := GameData.make_label("Монеты: %d" % int(GameData.profile["coins"]), 20, Color(1.0, 0.85, 0.3))
    content.add_child(coins_label)

    if status_message != "":
        content.add_child(GameData.make_label(status_message, 16, Color(0.95, 0.65, 0.45)))

    content.add_child(HSeparator.new())
    content.add_child(GameData.make_label("Мои роботы (%d):" % GameData.robots.size(), 22))

    ## Список роботов: выбор активного + продажа неактивных.
    for robot: Dictionary in GameData.robots:
        var robot_id := String(robot["id"])
        var is_active := robot_id == GameData.active_robot_id

        var row := HBoxContainer.new()
        content.add_child(row)

        var select_button := GameData.make_button(
            "Сейчас активен" if is_active else "Сделать активным", 14)
        select_button.disabled = is_active
        select_button.pressed.connect(func() -> void:
            GameData.set_active_robot(robot_id)
            _rebuild())
        row.add_child(select_button)

        var sell_button := GameData.make_button("Продать за %d" % GameData.sell_price(robot), 14)
        sell_button.disabled = is_active or GameData.robots.size() <= 1
        sell_button.pressed.connect(func() -> void:
            _on_sell_pressed(robot_id, sell_button))
        row.add_child(sell_button)

        var info := GameData.make_label(
            "%s%s — уровень %d, HP %d/%d" % [
                "[АКТИВНЫЙ] " if is_active else "",
                String(robot["name"]), int(robot["level"]),
                int(robot["hp"]), int(robot["max_hp"]),
            ], 16)
        row.add_child(info)

    ## Прокачка и снаряжение активного робота.
    var active := GameData.get_active_robot()
    if active.is_empty():
        content.add_child(GameData.make_label("Нет активного робота.", 16, Color(0.9, 0.6, 0.5)))
        _add_footer(content)
        return

    content.add_child(HSeparator.new())
    content.add_child(GameData.make_label(
        "Прокачка: %s (уровень %d, HP %d/%d)" % [
            String(active["name"]), int(active["level"]),
            int(active["hp"]), int(active["max_hp"]),
        ], 20))

    var level_cost := 50 * int(active["level"])
    var level_button := GameData.make_button(
        "Уровень +1 (макс. %d) — %d монет" % [GameData.MAX_LEVEL, level_cost], 16)
    level_button.disabled = int(active["level"]) >= GameData.MAX_LEVEL
    level_button.pressed.connect(func() -> void:
        _apply_result(GameData.upgrade_level(String(active["id"]))))
    content.add_child(level_button)

    var hp_cost := 40 * int(active["level"])
    var hp_button := GameData.make_button("HP +20 — %d монет" % hp_cost, 16)
    hp_button.pressed.connect(func() -> void:
        _apply_result(GameData.upgrade_hp(String(active["id"]))))
    content.add_child(hp_button)

    ## Броня (видимая деталь на модели).
    content.add_child(GameData.make_label("Броня (видна на модели робота):", 20))
    var armor_row := HBoxContainer.new()
    armor_row.add_theme_constant_override("separation", 8)
    content.add_child(armor_row)
    var available_armors: Array[String] = ["none"]
    for armor_key: String in GameData.armor_inventory:
        if not available_armors.has(armor_key):
            available_armors.append(armor_key)
    for armor_key: String in available_armors:
        var armor_button := GameData.make_button(String(GameData.ARMOR_STATS[armor_key]["name"]), 14)
        armor_button.disabled = String(active["armor"]) == armor_key
        armor_button.pressed.connect(func() -> void:
            _apply_result(GameData.equip_armor(String(active["id"]), armor_key)))
        armor_row.add_child(armor_button)
    if GameData.armor_inventory.is_empty():
        content.add_child(GameData.make_label(
            "Другую броню можно купить в инвентаре.",
            15, Color(0.7, 0.75, 0.85)))

    ## Оружие из инвентаря.
    content.add_child(GameData.make_label("Оружие (открывается из яиц):", 20))
    var weapon_row := HBoxContainer.new()
    weapon_row.add_theme_constant_override("separation", 8)
    content.add_child(weapon_row)
    var available: Array[String] = ["fists"]
    for weapon: String in GameData.weapon_inventory:
        if not available.has(weapon):
            available.append(weapon)
    for weapon_key: String in available:
        var weapon_button := GameData.make_button(String(GameData.WEAPON_STATS[weapon_key]["name"]), 14)
        weapon_button.disabled = String(active["weapon"]) == weapon_key
        weapon_button.pressed.connect(func() -> void:
            _apply_result(GameData.equip_weapon(String(active["id"]), weapon_key)))
        weapon_row.add_child(weapon_button)
    if GameData.weapon_inventory.is_empty():
        content.add_child(GameData.make_label(
            "Инвентарь пуст: открой яйца на стенде, чтобы получить оружие.",
            15, Color(0.7, 0.75, 0.85)))

    ## Тестовый робот (нужен, чтобы попробовать продажу и обмен).
    if GameData.robots.size() < 3:
        var test_button := GameData.make_button("Получить тестового робота (бесплатно)", 16)
        test_button.pressed.connect(func() -> void:
            GameData.add_test_robot()
            _rebuild())
        content.add_child(test_button)

    _add_footer(content)


func _add_footer(content: VBoxContainer) -> void:
    content.add_child(HSeparator.new())
    var inventory := GameData.make_icon_button("Открыть инвентарь", "res://assets/icons/menuGrid.png", 16)
    inventory.pressed.connect(func() -> void:
        get_tree().change_scene_to_file("res://scenes/inventory.tscn"))
    content.add_child(inventory)
    var back := GameData.make_icon_button("В лобби", "res://assets/icons/home.png", 18)
    back.pressed.connect(func() -> void:
        get_tree().change_scene_to_file("res://scenes/lobby.tscn"))
    content.add_child(back)


func _on_sell_pressed(robot_id: String, button: Button) -> void:
    ## Двухшаговое подтверждение продажи.
    if armed_sell_id != robot_id:
        armed_sell_id = robot_id
        button.text = "Точно продать?"
        return
    var result := GameData.sell_robot(robot_id)
    if result == "ok":
        armed_sell_id = ""
        _rebuild()
    else:
        status_message = result
        armed_sell_id = ""
        _rebuild()


func _apply_result(result: String) -> void:
    if result != "ok":
        status_message = result
    else:
        status_message = ""
    _rebuild()
