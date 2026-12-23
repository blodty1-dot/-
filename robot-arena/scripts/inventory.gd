extends Control

var target_robot_id: String = ""
var status_message: String = ""


func _ready() -> void:
    var active := GameData.get_active_robot()
    if not active.is_empty():
        target_robot_id = String(active["id"])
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
    header.add_child(GameData.make_icon("res://assets/icons/menuGrid.png", 44))
    var title := GameData.make_label("ИНВЕНТАРЬ", 36)
    title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    title.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
    header.add_child(title)

    var coins_label := GameData.make_label(
        "Монеты: %d" % int(GameData.profile["coins"]), 22, Color(1.0, 0.85, 0.3))
    coins_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    content.add_child(coins_label)

    _add_robot_selector(content)

    if not status_message.is_empty():
        content.add_child(GameData.make_label(status_message, 16, Color(0.95, 0.65, 0.45)))

    var robot := GameData.get_robot_by_id(target_robot_id)
    if robot.is_empty():
        content.add_child(GameData.make_label("Выберите робота.", 18))
        _add_footer(content)
        return

    content.add_child(HSeparator.new())
    content.add_child(GameData.make_label("Снаряжение: %s" % String(robot["name"]), 22))
    content.add_child(GameData.make_label("Броня: %s | Оружие: %s" % [
        String(GameData.ARMOR_STATS[String(robot["armor"])]["name"]),
        String(GameData.WEAPON_STATS[String(robot["weapon"])]["name"]),
    ], 16))

    _add_weapons(content, robot)
    _add_armor(content, robot)
    _add_items(content)
    _add_footer(content)


func _add_robot_selector(content: VBoxContainer) -> void:
    var row := HBoxContainer.new()
    row.add_theme_constant_override("separation", 10)
    content.add_child(row)

    var label := GameData.make_label("Робот:", 18)
    label.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
    row.add_child(label)

    var selector := OptionButton.new()
    selector.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    for i in range(GameData.robots.size()):
        var robot: Dictionary = GameData.robots[i]
        selector.add_item("%s — ур. %d, HP %d/%d" % [
            String(robot["name"]), int(robot["level"]),
            int(robot["hp"]), int(robot["max_hp"]),
        ])
        if String(robot["id"]) == target_robot_id:
            selector.select(i)
    selector.item_selected.connect(_on_robot_selected)
    row.add_child(selector)


func _on_robot_selected(index: int) -> void:
    if index < 0 or index >= GameData.robots.size():
        return
    target_robot_id = String(GameData.robots[index]["id"])
    status_message = ""
    _rebuild()


func _add_weapons(content: VBoxContainer, robot: Dictionary) -> void:
    content.add_child(GameData.make_label("Оружие", 22))
    var available: Array[String] = ["fists"]
    for weapon_key: String in GameData.weapon_inventory:
        if not available.has(weapon_key):
            available.append(weapon_key)

    for weapon_key: String in available:
        var stats: Dictionary = GameData.WEAPON_STATS[weapon_key]
        var row := HBoxContainer.new()
        row.add_theme_constant_override("separation", 8)
        content.add_child(row)

        var info := GameData.make_label("%s — урон %.1f, перезарядка %.1f с" % [
            String(stats["name"]), float(stats["damage"]), float(stats["cooldown"]),
        ], 16)
        row.add_child(info)

        var equipped := String(robot["weapon"]) == weapon_key
        var button := GameData.make_button("Надето" if equipped else "Надеть", 14)
        button.disabled = equipped
        button.pressed.connect(func() -> void:
            _apply_result(GameData.equip_weapon(target_robot_id, weapon_key)))
        row.add_child(button)


func _add_armor(content: VBoxContainer, robot: Dictionary) -> void:
    content.add_child(GameData.make_label("Броня", 22))
    for armor_key: String in GameData.ARMOR_STATS:
        var stats: Dictionary = GameData.ARMOR_STATS[armor_key]
        var owned := GameData.has_armor(armor_key)
        var equipped := String(robot["armor"]) == armor_key
        var row := HBoxContainer.new()
        row.add_theme_constant_override("separation", 8)
        content.add_child(row)

        var info_text := "%s — защита %d%%" % [
            String(stats["name"]), int(float(stats["protection"]) * 100.0),
        ]
        if not owned:
            info_text += " | купить за %d монет" % int(stats["price"])
        var info := GameData.make_label(info_text, 16)
        row.add_child(info)

        var button_text := "Надеть"
        if equipped:
            button_text = "Надето"
        elif not owned:
            button_text = "Купить — %d монет" % int(stats["price"])
        var button := GameData.make_button(button_text, 14)
        button.disabled = equipped
        button.pressed.connect(func() -> void:
            if GameData.has_armor(armor_key):
                _apply_result(GameData.equip_armor(target_robot_id, armor_key))
            else:
                _apply_result(GameData.buy_armor(armor_key)))
        row.add_child(button)


func _add_items(content: VBoxContainer) -> void:
    content.add_child(GameData.make_label("Предметы", 22))
    for item_id: String in GameData.ITEM_STATS:
        var stats: Dictionary = GameData.ITEM_STATS[item_id]
        var count := GameData.get_item_count(item_id)
        var box := VBoxContainer.new()
        box.add_theme_constant_override("separation", 4)
        content.add_child(box)

        var info := GameData.make_label("%s x%d\n%s | продажа: %d монет" % [
            String(stats["name"]), count, String(stats["description"]), int(stats["price"]),
        ], 16)
        box.add_child(info)

        var buttons := HBoxContainer.new()
        buttons.add_theme_constant_override("separation", 8)
        box.add_child(buttons)

        if int(stats.get("heal", 0)) > 0:
            var use_button := GameData.make_button("Использовать", 14)
            use_button.disabled = count <= 0
            use_button.pressed.connect(func() -> void:
                _apply_result(GameData.use_item_on_robot(item_id, target_robot_id)))
            buttons.add_child(use_button)

        var sell_button := GameData.make_button("Продать — %d" % int(stats["price"]), 14)
        sell_button.disabled = count <= 0
        sell_button.pressed.connect(func() -> void:
            _apply_result(GameData.sell_item(item_id, 1)))
        buttons.add_child(sell_button)

        var buy_button := GameData.make_button("Купить — %d" % int(stats["price"]), 14)
        buy_button.pressed.connect(func() -> void:
            _apply_result(GameData.buy_item(item_id, 1)))
        buttons.add_child(buy_button)


func _apply_result(result: String) -> void:
    status_message = "Готово" if result == "ok" else result
    _rebuild()


func _add_footer(content: VBoxContainer) -> void:
    content.add_child(HSeparator.new())
    var row := HBoxContainer.new()
    row.add_theme_constant_override("separation", 10)
    content.add_child(row)

    var hangar_button := GameData.make_icon_button("В ангар", "res://assets/icons/wrench.png", 16)
    hangar_button.pressed.connect(func() -> void:
        get_tree().change_scene_to_file("res://scenes/hangar.tscn"))
    row.add_child(hangar_button)

    var back_button := GameData.make_icon_button("В лобби", "res://assets/icons/home.png", 16)
    back_button.pressed.connect(func() -> void:
        get_tree().change_scene_to_file("res://scenes/lobby.tscn"))
    row.add_child(back_button)
