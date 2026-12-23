extends Control
## Обмен роботами с ботом-торговцем. Двухэтапное подтверждение:
## сначала Ready, затем Confirm. Любое изменение состава сбрасывает Ready.
## Передача выполняется атомарно в GameData.trade_robot (без await).

var my_selected_id: String = ""
var trader_robot: Dictionary = {}
var ready_state := false
var done := false
var status_message: String = ""


func _ready() -> void:
    _reroll_trader()
    _rebuild()


func _reroll_trader() -> void:
    var level := 1
    var active := GameData.get_active_robot()
    if not active.is_empty():
        level = int(active["level"])
    trader_robot = GameData.generate_bot_data(level, false)
    ready_state = false


func _rebuild() -> void:
    for child in get_children():
        remove_child(child)
        child.queue_free()

    var content := GameData.build_page_background(self)

    var header := HBoxContainer.new()
    header.alignment = BoxContainer.ALIGNMENT_CENTER
    header.add_theme_constant_override("separation", 12)
    content.add_child(header)
    header.add_child(GameData.make_icon("res://assets/icons/multiplayer.png", 44))
    var title := GameData.make_label("ОБМЕН РОБОТАМИ", 36)
    title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    title.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
    header.add_child(title)

    var rules := GameData.make_label(
        "Правила: можно обменять только неактивного и не последнего робота. Сначала нажми Ready, затем Confirm. Любое изменение состава сбрасывает Ready.",
        15, Color(0.75, 0.8, 0.9))
    content.add_child(rules)

    if status_message != "":
        content.add_child(GameData.make_label(status_message, 18,
            Color(0.4, 0.9, 0.4) if done else Color(0.95, 0.65, 0.45)))

    var columns := HBoxContainer.new()
    columns.size_flags_vertical = Control.SIZE_EXPAND_FILL
    columns.add_theme_constant_override("separation", 30)
    content.add_child(columns)

    ## Левая колонка: мои роботы (не активные).
    var left := VBoxContainer.new()
    left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    left.add_theme_constant_override("separation", 8)
    columns.add_child(left)
    left.add_child(GameData.make_label("Твои роботы (не активные):", 20))

    var candidates := 0
    for robot: Dictionary in GameData.robots:
        var robot_id := String(robot["id"])
        if robot_id == GameData.active_robot_id:
            continue
        if GameData.robots.size() <= 1:
            continue
        candidates += 1
        var button_text := "%s — уровень %d, HP %d/%d, оружие: %s%s" % [
            String(robot["name"]), int(robot["level"]),
            int(robot["hp"]), int(robot["max_hp"]),
            String(GameData.WEAPON_STATS[String(robot["weapon"])]["name"]),
            "  [ВЫБРАН]" if robot_id == my_selected_id else "",
        ]
        var robot_button := GameData.make_button(button_text, 14)
        robot_button.disabled = done
        robot_button.pressed.connect(func() -> void:
            if my_selected_id != robot_id:
                my_selected_id = robot_id
                ready_state = false
                status_message = "Состав изменился: Ready сброшен."
                _rebuild())
        left.add_child(robot_button)

    if candidates == 0:
        left.add_child(GameData.make_label(
            "Нет доступных роботов для обмена. Нужен минимум 2 робота и неактивный выбор.",
            16, Color(0.9, 0.6, 0.5)))

    ## Правая колонка: робот торговца.
    var right := VBoxContainer.new()
    right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    right.add_theme_constant_override("separation", 8)
    columns.add_child(right)
    right.add_child(GameData.make_label("Робот торговца:", 20))
    if trader_robot.is_empty():
        right.add_child(GameData.make_label("-", 16))
    else:
        right.add_child(GameData.make_label(
            "%s — уровень %d, HP %d/%d\nБроня: %s | Оружие: %s" % [
                String(trader_robot["name"]), int(trader_robot["level"]),
                int(trader_robot["hp"]), int(trader_robot["max_hp"]),
                String(GameData.ARMOR_STATS[String(trader_robot["armor"])]["name"]),
                String(GameData.WEAPON_STATS[String(trader_robot["weapon"])]["name"]),
            ], 16))
    var reroll_button := GameData.make_button("Другой вариант", 14)
    reroll_button.disabled = done
    reroll_button.pressed.connect(func() -> void:
        _reroll_trader()
        status_message = "Торговец предлагает другого робота: Ready сброшен."
        _rebuild())
    right.add_child(reroll_button)

    ## Нижние кнопки: Ready и Confirm.
    content.add_child(HSeparator.new())
    var controls := HBoxContainer.new()
    controls.add_theme_constant_override("separation", 16)
    content.add_child(controls)

    var ready_button := GameData.make_button("Ready", 18)
    ready_button.disabled = my_selected_id == "" or done
    ready_button.pressed.connect(func() -> void:
        ready_state = true
        status_message = "Готов к обмену: нажми Confirm, чтобы завершить."
        _rebuild())
    controls.add_child(ready_button)

    var confirm_button := GameData.make_button("Confirm", 18)
    confirm_button.disabled = not ready_state or done
    confirm_button.pressed.connect(_on_confirm)
    controls.add_child(confirm_button)

    _add_footer(content)


func _on_confirm() -> void:
    if not ready_state or done or my_selected_id == "":
        return
    var result := GameData.trade_robot(my_selected_id, trader_robot)
    if result == "ok":
        done = true
        my_selected_id = ""
        ready_state = false
        status_message = "Обмен завершён! Робот торговца теперь твой."
        _reroll_trader()
    else:
        ready_state = false
        status_message = result
    _rebuild()


func _add_footer(content: VBoxContainer) -> void:
    var back := GameData.make_icon_button("В лобби", "res://assets/icons/home.png", 18)
    back.pressed.connect(func() -> void:
        get_tree().change_scene_to_file("res://scenes/lobby.tscn"))
    content.add_child(back)
