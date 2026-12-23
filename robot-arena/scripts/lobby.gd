extends Control
## Лобби: профиль, активный робот и переходы во все режимы игры.

func _ready() -> void:
    var content := GameData.build_page_background(self)

    var header := HBoxContainer.new()
    header.alignment = BoxContainer.ALIGNMENT_CENTER
    header.add_theme_constant_override("separation", 14)
    content.add_child(header)
    header.add_child(GameData.make_icon("res://assets/icons/trophy.png", 52))
    var title := GameData.make_label("АРЕНА РОБОТОВ", 42)
    title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    title.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
    header.add_child(title)

    var coins_label := GameData.make_label("Монеты: %d" % int(GameData.profile["coins"]), 22, Color(1.0, 0.85, 0.3))
    coins_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    content.add_child(coins_label)

    var robot := GameData.get_active_robot()
    if robot.is_empty():
        content.add_child(GameData.make_label("Нет активного робота", 18))
    else:
        content.add_child(GameData.make_label(
            "Активный робот: %s | Уровень: %d | HP: %d/%d\nБроня: %s | Оружие: %s" % [
                String(robot["name"]), int(robot["level"]),
                int(robot["hp"]), int(robot["max_hp"]),
                String(GameData.ARMOR_STATS[String(robot["armor"])]["name"]),
                String(GameData.WEAPON_STATS[String(robot["weapon"])]["name"]),
            ], 18))

    content.add_child(HSeparator.new())

    var btn_1v1 := GameData.make_icon_button("Арена 1v1 (против бота) — победа 50 монет", "res://assets/icons/target.png", 20)
    btn_1v1.pressed.connect(_go_arena.bind("1v1"))
    content.add_child(btn_1v1)

    var btn_2v2 := GameData.make_icon_button("Арена 2v2 (2 на 2 против ботов) — победа 80 монет", "res://assets/icons/multiplayer.png", 20)
    btn_2v2.pressed.connect(_go_arena.bind("2v2"))
    content.add_child(btn_2v2)

    var btn_eggs := GameData.make_icon_button("Стенд яиц (E — открыть яйцо)", "res://assets/icons/star.png", 20)
    btn_eggs.pressed.connect(_go_scene.bind("res://scenes/egg_stand.tscn"))
    content.add_child(btn_eggs)

    var btn_hangar := GameData.make_icon_button("Ангар (прокачка, броня, продажа роботов)", "res://assets/icons/wrench.png", 20)
    btn_hangar.pressed.connect(_go_scene.bind("res://scenes/hangar.tscn"))
    content.add_child(btn_hangar)

    var btn_inventory := GameData.make_icon_button("Инвентарь (оружие, броня, предметы)", "res://assets/icons/menuGrid.png", 20)
    btn_inventory.pressed.connect(_go_scene.bind("res://scenes/inventory.tscn"))
    content.add_child(btn_inventory)

    var btn_trade := GameData.make_icon_button("Обмен роботами (Ready → Confirm)", "res://assets/icons/gamepad.png", 20)
    btn_trade.pressed.connect(_go_scene.bind("res://scenes/trade.tscn"))
    content.add_child(btn_trade)

    content.add_child(HSeparator.new())

    var controls := GameData.make_label(
        "Управление в бою: WASD — движение, ЛКМ — удар, F (удерживать) — блок, E — открыть яйцо.",
        15, Color(0.7, 0.75, 0.85))
    content.add_child(controls)


func _go_arena(mode: String) -> void:
    GameData.arena_mode = mode
    _go_scene("res://scenes/arena.tscn")


func _go_scene(path: String) -> void:
    get_tree().change_scene_to_file(path)
