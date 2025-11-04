
sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "com/monsterenergy/qm/zqmsamplelog/js/Formatter",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/Token",
    "sap/ui/core/BusyIndicator",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/Fragment",
    "sap/ui/table/Table",
    "sap/ui/export/Spreadsheet",
    "sap/ui/export/library",
    "sap/ui/table/Column",
    "sap/m/Label",
    "sap/m/Text",

], function (
    Controller, Formatter, JSONModel, Filter, FilterOperator, Token, BusyIndicator, MessageToast, MessageBox, Fragment, Table, Spreadsheet, exportLibrary, Column, Label, Text
) {
    "use strict";

    return Controller.extend("com.monsterenergy.qm.zqmsamplelog.controller.View1", {
        formatter: Formatter,
        async onInit() {
            this._loadPlantF4();
            const oView = this.getView();
            this.applyData = this.applyData.bind(this);
            this.fetchData = this.fetchData.bind(this);
            this.getFiltersWithValues = this.getFiltersWithValues.bind(this);

            this.oFilterBar = this.getView().byId("filterbar");
            this.oTable = this.getView().byId("table");

            if (this.oFilterBar) {
                this.oFilterBar.registerFetchData(this.fetchData);
                this.oFilterBar.registerApplyData(this.applyData);
                this.oFilterBar.registerGetFiltersWithValues(this.getFiltersWithValues);
                this.oFilterBar.fireFilterChange();
            }

            if (this.oTable) {
                this.oTable.setShowOverlay(false);
            }

        },
        /*
        onDateChange: function (oEvent) {
            const oDateControl = oEvent.getSource();
            const oParams = oEvent.getParameters();
            if (oParams.valid && oParams.value) {
                const oPopup = oDateControl._oPopup;
                if (oPopup && typeof oPopup.close === "function") {
                    oPopup.close();
                } else {
                    oDateControl.$().find("input").blur();
                }
            }
            this.onFilterGroupItemChange(oEvent);
        },
        */
        onDateChange: function (oEvent) {
            var oCtrl = oEvent.getSource();
            var dFrom = oCtrl.getDateValue();
            var dTo = oCtrl.getSecondDateValue();

            if (dFrom && dTo) {
                var sFrom = this.formatter.dateFormatter(dFrom);
                var sTo = this.formatter.dateFormatter(dTo);

                oCtrl.setValueStateText(sFrom + " - " + sTo); // Display only
            } else if (dFrom) {
                var sOnly = this.formatter.dateFormatter(dFrom);
                oCtrl.setValueStateText(sOnly);
            } else {
                oCtrl.setValueStateText("");
            }
        },


        // Dynamic generation of table 
        loadSampleLogData: async function (aFilters) {
            const oModel = this.getOwnerComponent().getModel();
            const oView = this.getView();

            oView.setBusy(true);

            try {
                const oResponse = await new Promise((resolve, reject) => {
                    oModel.read("/SampleLogSet", {
                        filters: aFilters,
                        success: resolve,
                        error: reject
                    });
                });

                oView.setBusy(false);
                const aResults = oResponse?.results || [];

                if (!aResults.length) {
                    MessageToast.show("No records found for the selected filters.");
                    this._clearTable();
                    return;
                }

                const sJson = aResults[0].JSON || "[]";

                let aRows;
                try {
                    aRows = JSON.parse(sJson);
                } catch (e) {
                    MessageBox.error("Invalid JSON response from backend.");
                    return;
                }

                if (!Array.isArray(aRows) || aRows.length === 0) {
                    MessageToast.show("No data available to display.");
                    this._clearTable();
                    return;
                }

                this._applyDataAndBuildTable(aRows);

            } catch (err) {
                oView.setBusy(false);
                const msg = err?.message || "Unexpected error occurred.";
                MessageBox.error("Failed to retrieve data. " + msg);
            }
        },

        _applyDataAndBuildTable: function (aRows) {
            if (!Array.isArray(aRows) || aRows.length === 0) {
                MessageToast.show("No data to display");
                this._clearTable();
                return;
            }

            const headerObject = aRows[0];

            const aColumns = Object.keys(headerObject).map(key => ({
                label: String(headerObject[key]),
                prop: key
            }));

            const dataRows = aRows.slice(1);

            const oModel = new JSONModel({ results: dataRows });
            this.getView().setModel(oModel, "DynamicModel");

            this._buildResponsiveTable(aColumns);
        },

        _buildResponsiveTable: function (aColumns) {
            const oTable = this.byId("dynamicTable");
            if (!oTable) return;

            oTable.destroyColumns();
            oTable.unbindRows();

            const COLUMN_WIDTH_REM = 12;

            aColumns.forEach(col => {
                oTable.addColumn(
                    new sap.ui.table.Column({
                        label: new sap.m.Label({ text: col.label }),
                        template: new sap.m.Text({ text: `{DynamicModel>${col.prop}}` }),
                        width: `${COLUMN_WIDTH_REM}rem`,
                        sortProperty: col.prop,
                        filterProperty: col.prop,
                        customData: [
                            new sap.ui.core.CustomData({ key: "prop", value: col.prop })
                        ]
                    })
                );
            });

            oTable.bindRows("DynamicModel>/results");
        },

        _onMultiInputValidate: function (oArgs) {
            const sText = oArgs.text?.trim();
            return sText ? new Token({ key: sText, text: sText }) : null;
        },

        onOpenColumnSelector: function () {
            const oTable = this.byId("dynamicTable");
            if (!oTable) {
                MessageToast.show("Table not found.");
                return;
            }

            const aColumns = oTable.getColumns().map(col => ({
                label: col.getLabel().getText(),
                prop: col.getCustomData()[0]?.getValue(),
                selected: true
            }));

            if (!this._oColumnPopover) {
                this._oColumnPopover = new sap.m.ResponsivePopover({
                    title: "Select Columns",
                    contentWidth: "280px",
                    placement: "Auto",
                    content: [
                        new sap.m.List({
                            id: this.createId("columnSelectorList"),
                            mode: "MultiSelect",
                            includeItemInSelection: true,
                            items: {
                                path: "/cols",
                                template: new sap.m.StandardListItem({
                                    title: "{label}",
                                    selected: "{selected}"
                                })
                            }
                        })
                    ],
                    endButton: new sap.m.Button({
                        text: "Export",
                        type: "Emphasized",
                        press: this.onExportSelected.bind(this)
                    })
                });
                this.getView().addDependent(this._oColumnPopover);
            }

            const oModel = new JSONModel({ cols: aColumns });
            this._oColumnPopover.setModel(oModel);

            const oTarget = this.byId("buttonExportSelected") || oTable;
            this._oColumnPopover.openBy(oTarget);
        },

        onExportSelected: async function () {
            const oModel = this.getView().getModel("DynamicModel");
            if (!oModel) {
                MessageToast.show("No data to export.");
                return;
            }

            const aData = oModel.getProperty("/results") || [];
            if (!aData.length) {
                MessageToast.show("No data available.");
                return;
            }

            const oList = sap.ui.getCore().byId(this.createId("columnSelectorList"));
            const aSelectedItems = oList.getSelectedItems();

            if (!aSelectedItems.length) {
                MessageToast.show("Select at least one column.");
                return;
            }

            const aSelectedCols = aSelectedItems.map(item => {
                const ctx = item.getBindingContext();
                const data = ctx.getObject();
                return {
                    label: data.label,
                    property: data.prop,
                    type: sap.ui.export.EdmType.String
                };
            });

            const oExport = new sap.ui.export.Spreadsheet({
                workbook: {
                    columns: aSelectedCols,
                    context: { sheetName: "SampleLog_Report" }
                },
                dataSource: aData,
                fileName: "SampleLog_Report.xlsx"
            });

            await oExport.build();
            oExport.destroy();
            MessageToast.show("Export completed.");
            this._oColumnPopover.close();
        },

        onExportAll: async function () {
            const oModel = this.getView().getModel("DynamicModel");
            const oTable = this.byId("dynamicTable");

            if (!oModel || !oTable) {
                MessageToast.show("Nothing to export.");
                return;
            }

            const aData = oModel.getProperty("/results") || [];
            if (!aData.length) {
                MessageToast.show("No data available.");
                return;
            }

            const aColumns = oTable.getColumns().map(col => ({
                label: col.getLabel().getText(),
                property: col.getCustomData()[0]?.getValue(),
                type: sap.ui.export.EdmType.String
            }));

            const oExport = new sap.ui.export.Spreadsheet({
                workbook: {
                    columns: aColumns,
                    context: { sheetName: "SampleLog_Report" }
                },
                dataSource: aData,
                fileName: "SampleLog_Report.xlsx"
            });

            await oExport.build();
            oExport.destroy();
            MessageToast.show("Export completed.");
        },

        fetchData: function () {
            var aData = [];
            var aFilterItems = this.oFilterBar.getAllFilterItems();
            var oFilterItem = null;
            var oFilterData = null;

            for (var i = 0; i < aFilterItems.length; i++) {
                oFilterItem = aFilterItems[i];
                oFilterData = {
                    groupName: oFilterItem.getGroupName(),
                    fieldName: oFilterItem.getName(),
                    fieldData: this._getFilterBarControlValue(oFilterItem.getControl())
                };
                aData.push(oFilterData);
            }

            return aData;
        },

        /**
         * Event handler for Filterbar applyData.
         * Applies Filter values to Filterbar FilterItem COntrols.
         * @param {Object[]} aData, which having groupName, fieldName, fieldData.
         * @public
         */
        applyData: function (aData) {
            var oDataObject = null;
            var oControl = null;

            for (var i = 0; i < aData.length; i++) {
                oDataObject = aData[i];
                oControl = this.oFilterBar.determineControlByName(oDataObject.fieldName, oDataObject.groupName);
                this._setFilterBarControlValue(oControl, oDataObject.fieldData);
            }
        },

        /**
         * Event handler for Filterbar getFiltersWithValues method.
         * @returns {Object[]} Filter control and values.
         * @public
         */
        getFiltersWithValues: function () {
            var aFiltersWithValue = [];
            var aFilterGroupItems = this.oFilterBar.getFilterGroupItems();
            var oFilterGroupItem = null;
            var oControl = null;

            for (var i = 0; i < aFilterGroupItems.length; i++) {
                oFilterGroupItem = aFilterGroupItems[i];
                oControl = oFilterGroupItem.getControl();

                if (oControl && this._getFilterBarControlValue(oControl) && this._getFilterBarControlValue(oControl).length > 0) {
                    aFiltersWithValue.push(oFilterGroupItem);
                }
            }

            return aFiltersWithValue;
        },

        /**
         * Internal helper method to get the Filterbar FilterItem Control values 
         * @param {sap.ui.core.Control} FilterItem Control
         * @returns {String} sValue, Filter Value
         * @private
         */
        _getFilterBarControlValue: function (oControl) {
            var sValue = "";

            if (oControl instanceof sap.m.ComboBox) {
                sValue = oControl.getSelectedKey();
            } else if (oControl instanceof sap.m.MultiInput) {
                sValue = oControl.getTokens();
            } else if (oControl instanceof sap.m.DateRangeSelection) {
                sValue = oControl.getValue();
            } else if (oControl instanceof sap.m.Input) {
                sValue = oControl.getValue();
            } else if (oControl instanceof sap.m.Select) {
                sValue = oControl.getSelectedKey();
            }
            return sValue;
        },

        /**
        * Internal helper method to sets the Filterbar FilterItem Control values 
        * @param {sap.ui.core.Control, String} oControl, sValue FilterItem Control and its Value
        * @private
        */
        _setFilterBarControlValue: function (oControl, sValue) {
            if (oControl instanceof sap.m.ComboBox) {
                oControl.setSelectedKey(sValue);
            } else if (oControl instanceof sap.m.Select) {
                oControl.setSelectedKey(sValue);
            } else if (oControl instanceof sap.m.MultiInput) {
                oControl.setTokens(sValue);
            } else if (oControl instanceof sap.m.DateRangeSelection) {
                oControl.setValue(sValue);
            }
        },

        /**
         * Event handler for Filter Group Item Change Event.
         * Fires the Filterbar Filter change event
         * @param {sap.ui.base.Event} oEvent The Change Event
         * @public
         */
        onFilterGroupItemChange: function (oEvent) {
            this.oFilterBar.fireFilterChange(oEvent);
        },

        _formatODataDate: function (oDate) {
            return oDate.toISOString().split("T")[0]; // "YYYY-MM-DD"
        },

        //Search bar
        onSearch: function () {
            var sPlant = this._getValues("plantMInput");
            if (!sPlant || sPlant.length === 0) {
                sap.m.MessageBox.warning("Please select a Plant first.");
                return;
            }
            var aFilters = this._createFiltersForHeaderTable();
            if (!aFilters || aFilters.length === 0) {
                this.loadSampleLogData([]);
                return;
            }

            this.loadSampleLogData(aFilters);

        },
        _createFiltersForHeaderTable: function () {
            var aFilters = [];


            var aPlantValues = this._getValues("plantMInput");
            if (aPlantValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aPlantValues.map(function (v) {
                        return new sap.ui.model.Filter("Werk", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aMaterialValues = this._getValues("materialMInput");
            if (aMaterialValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aMaterialValues.map(function (v) {
                        return new sap.ui.model.Filter("Matnr", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aBatchValues = this._getValues("batchMInput");
            if (aBatchValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aBatchValues.map(function (v) {
                        return new sap.ui.model.Filter("Charg", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aFormulaValues = this._getValues("formulaMInput");
            if (aFormulaValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aFormulaValues.map(function (v) {
                        return new sap.ui.model.Filter("Zzhbcformula", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aInspectionValues = this._getValues("inspectionlotMInput");
            if (aInspectionValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aInspectionValues.map(function (v) {
                        return new sap.ui.model.Filter("Prueflos", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aSyrupValues = this._getValues("syrupBatchMInput");
            if (aSyrupValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aSyrupValues.map(function (v) {
                        return new sap.ui.model.Filter("Userc1", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aSampleTypeValues = this._getValues("sampleTypeMInput");
            if (aSampleTypeValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aSampleTypeValues.map(function (v) {
                        return new sap.ui.model.Filter("Userc2", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aSampleNumValues = this._getValues("sampleNumberMInput");
            if (aSampleNumValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aSampleNumValues.map(function (v) {
                        return new sap.ui.model.Filter("Usern2", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aAnalystValues = this._getValues("analystNameMInput");
            if (aAnalystValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aAnalystValues.map(function (v) {
                        return new sap.ui.model.Filter("Analyst", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }


            var aArtworkValues = this._getValues("artworkIdMInput");
            if (aArtworkValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aArtworkValues.map(function (v) {
                        return new sap.ui.model.Filter("ArtID", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }

            var aAnalysisDateValues = this._getValues("analysisDateMInput");
            if (aAnalysisDateValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aAnalysisDateValues.map(function (v) {
                        return new sap.ui.model.Filter("Date_Any", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }

            var aTimestampValues = this._getValues("timestampMInput");
            if (aTimestampValues.length > 0) {
                aFilters.push(new sap.ui.model.Filter(
                    aTimestampValues.map(function (v) {
                        return new sap.ui.model.Filter("Time_St", sap.ui.model.FilterOperator.EQ, v);
                    }),
                    false
                ));
            }

            var oDate = this.byId("dateRangeSelection");
            if (oDate) {
                var dFrom = oDate.getDateValue();
                var dTo = oDate.getSecondDateValue();
                if (dFrom && dTo) {
                    aFilters.push(new sap.ui.model.Filter(
                        "Hsdat",
                        sap.ui.model.FilterOperator.BT,
                        this._formatODataDate(dFrom),
                        this._formatODataDate(dTo)
                    ));
                }
            }

            return aFilters;
        },



        _readOData: function (sPath, aFilters = []) {
            const oModel = this.getOwnerComponent().getModel();

            return new Promise((resolve, reject) => {
                oModel.read(sPath, {
                    filters: aFilters,
                    success: oData => resolve(oData.results || []),
                    error: oError => {
                        let sMsg = "Unexpected error occurred.";
                        try {
                            sMsg = JSON.parse(oError.responseText)?.error?.message?.value || sMsg;
                        } catch { }
                        MessageBox.error(sMsg);
                        reject(sMsg);
                    }
                });
            });
        },

        //Plant F4
        _loadPlantF4: async function () {
            try {
                const aResults = await this._readOData("/Plant_F4Set");
                this.getView().setModel(new JSONModel({ results: aResults }), "PlantF4Model");

                if (aResults.length) {
                    const oInput = this.byId("plantMInput");
                    oInput.removeAllTokens();
                    oInput.addToken(new Token({
                        key: aResults[0].Werks,
                        text: `${aResults[0].Werks} (${aResults[0].Name1})`
                    }));

                    this.onPlantTokenUpdate();
                }
            } catch (e) {
                MessageBox.error("Unable to load Plants");
            }
        },

        onOpenDialogPlantValueHelpF4: async function () {
            const oView = this.getView();

            if (!this._oPlantDialog) {
                this._oPlantDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.MultiPlantValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oPlantDialog);
            }

            this._oPlantDialog.setModel(oView.getModel("PlantF4Model"), "PlantF4Model");
            this._oPlantDialog.open();
        },

        onPlantChange: function (oEvent) {
            const oInput = oEvent.getSource();
            const sValue = oInput.getValue().trim();

            if (sValue) {
                oInput.removeAllTokens();
                oInput.addToken(new sap.m.Token({
                    key: sValue,
                    text: sValue
                }));
            }
        },

        onPlantSearch: function (oEvent) {
            const sQuery = oEvent.getParameter("value")?.trim();
            const oBinding = oEvent.getSource().getBinding("items");

            oBinding.filter(sQuery ? [
                new Filter({
                    filters: [
                        new Filter("Werks", FilterOperator.Contains, sQuery),
                        new Filter("Name1", FilterOperator.Contains, sQuery)
                    ],
                    and: false
                })
            ] : []);
        },

        onPlantConfirm: function (oEvent) {
            const oInput = this.byId("plantMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: `${item.getTitle()} (${item.getDescription()})`
                }));
            });

            this.onPlantTokenUpdate();
        },

        onPlantTokenUpdate: function () {
            this._clearInput("materialMInput");
            this._clearInput("batchMInput");
            this._clearInput("formulaMInput");
            this._clearInput("inspectionlotMInput");
            this._clearInput("syrupBatchMInput");
            this._clearInput("sampleTypeMInput");
            this._clearInput("sampleNumberMInput");
            this._clearInput("analystNameMInput");
            this._clearInput("artworkIdMInput");
            this._clearInput("analysisDateMInput");
            this._clearInput("timestampMInput");

            if (this._getValues("plantMInput")) {
                this._loadMaterialF4();
                this._loadFormulaF4();
                this._loadBatchF4();
                this._loadInspectionLotF4();
                this._loadSampleTypeF4();
                this._loadSyrupBatchF4();
                this._loadSampleNumberF4();
                this._loadAnalystNameF4();
                this._loadArtworkF4();
                this._loadAnalysisDateF4();
                this._loadTimestampF4();
            }
        },

        // MATERIAL F4
        _loadMaterialF4: async function () {
            const aPlants = this._getValues("plantMInput");
            if (!aPlants.length) return;

            const aFilters = [
                new Filter({
                    filters: aPlants.map(p => new Filter("Werks", FilterOperator.EQ, p)),
                    and: false
                })
            ];

            const aResults = await this._readOData("/Material_F4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "MaterialF4Model"
            );
        },

        onOpenDialogMaterialValueHelpF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadMaterialF4();

            const oView = this.getView();
            if (!this._oMaterialDialog) {
                this._oMaterialDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.MaterialValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oMaterialDialog);
            }

            this._oMaterialDialog.setModel(oView.getModel("MaterialF4Model"), "MaterialF4Model");
            this._oMaterialDialog.open();
        },

        onMaterialConfirm: function (oEvent) {
            const oInput = this.byId("materialMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: `${item.getTitle()} - ${item.getDescription()}`
                }));
            });

            this.onMaterialTokenUpdate();
        },
        onMaterialSearch: function (oEvent) {
            var sSearchQuery = oEvent.getParameter("value");
            var oBinding = oEvent.getSource().getBinding("items");
            var oFilter = new Filter({
                filters: [
                    new Filter({ path: "Matnr", operator: FilterOperator.Contains, value1: sSearchQuery }),
                    new Filter({ path: "Maktx", operator: FilterOperator.Contains, value1: sSearchQuery }),
                ],
                and: false
            });

            if (sSearchQuery) {
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },
        onMaterialTokenUpdate: function () {
            this._clearInput("batchMInput");
            this._clearInput("formulaMInput");

            if (this._getValues("materialMInput")) {
                this._loadBatchF4();
            }
        },

        //BATCH F4
        _loadBatchF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");

            if (!aPlants.length) return;

            const aFilters = [
                new Filter({
                    filters: aPlants.map(p => new Filter("Werks", FilterOperator.EQ, p)),
                    and: false
                })
            ];

            if (aMaterials.length) {
                aFilters.push(
                    new Filter({
                        filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                        and: false
                    })
                );
            }

            const aResults = await this._readOData("/Batch_F4Set", aFilters);
            this.getView().setModel(new JSONModel({ results: aResults }), "BatchF4Model");
        },


        onOpenDialogBatchValueHelpF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadBatchF4();

            const oView = this.getView();
            if (!this._oBatchDialog) {
                this._oBatchDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.BatchValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oBatchDialog);
            }

            this._oBatchDialog.setModel(oView.getModel("BatchF4Model"), "BatchF4Model");
            this._oBatchDialog.open();
        },

        onBatchConfirm: function (oEvent) {
            const oInput = this.byId("batchMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                const sKey = item.getTitle();
                const sDesc = item.getDescription();

                const sText = sDesc ? `${sKey} (${sDesc})` : sKey;

                oInput.addToken(new Token({
                    key: sKey,
                    text: sText
                }));
            });

            this.onBatchTokenUpdate();
        },

        onBatchSearch: function (oEvent) {
            var sSearchQuery = oEvent.getParameter("value");
            var oBinding = oEvent.getSource().getBinding("items");
            var oFilter = new Filter({
                filters: [
                    new Filter({ path: "Charg", operator: FilterOperator.Contains, value1: sSearchQuery }),

                ],
                and: false
            });

            if (sSearchQuery) {
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },
        onBatchTokenUpdate: function () {
            this._clearInput("formulaMInput");

            if (this._getValues("batchMInput")) {
                this._loadFormulaF4();
            }
        },

        // FORMULA F4
        _loadFormulaF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/HBCFORMULASet", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "FormulaF4Model"
            );
        },

        onOpenDialogFormulaValueHelpF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }

            await this._loadFormulaF4();

            const oView = this.getView();
            if (!this._oFormulaDialog) {
                this._oFormulaDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.FormulaValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oFormulaDialog);
            }

            this._oFormulaDialog.setModel(oView.getModel("FormulaF4Model"), "FormulaF4Model");
            this._oFormulaDialog.open();
        },

        onFormulaConfirm: function (oEvent) {
            const oInput = this.byId("formulaMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                const sKey = item.getTitle();
                const sDesc = item.getDescription();

                const sText = sDesc ? `${sKey} (${sDesc})` : sKey;

                oInput.addToken(new Token({
                    key: sKey,
                    text: sText
                }));
            });
        },

        onFormulaSearch: function (oEvent) {
            var sSearchQuery = oEvent.getParameter("value");
            var oBinding = oEvent.getSource().getBinding("items");
            var oFilter = new Filter({
                filters: [
                    new Filter({ path: "Zzhbcformula", operator: FilterOperator.Contains, value1: sSearchQuery }),

                ],
                and: false
            });

            if (sSearchQuery) {
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },


        //Inspection Lot F4
        _loadInspectionLotF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/InspLotF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "InspectionLotF4Model"
            );
        },

        onOpenDialogInspectionLotValueHelpF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadInspectionLotF4();
            const oView = this.getView();

            if (!this._oInspLotDialog) {
                this._oInspLotDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.InspectionLotValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oInspLotDialog);
            }
            this._oInspLotDialog.open();
        },

        onInspectionLotConfirm: function (oEvent) {
            const oInput = this.byId("inspectionlotMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: `${item.getTitle()} - ${item.getDescription()}`
                }));
            });

            this.onInspectionLotTokenUpdate();
        },
        onInspectionLotSearch: function (oEvent) {
            var sSearchQuery = oEvent.getParameter("value");
            var oBinding = oEvent.getSource().getBinding("items");
            var oFilter = new Filter({
                filters: [
                    new Filter({ path: "Prueflos", operator: FilterOperator.Contains, value1: sSearchQuery }),

                ],
                and: false
            });

            if (sSearchQuery) {
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },
        onInspectionLotTokenUpdate: function () {

        },

        //Sample Type F4
        _loadSampleTypeF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            aFilters.push(new Filter("MstrChar", FilterOperator.EQ, "USERC2"));

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/CharResultF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "SampleTypeF4Model"
            );
        },

        onSampleTypeF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadSampleTypeF4();

            const oView = this.getView();
            if (!this._oSampleTypeDialog) {
                this._oSampleTypeDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.SampleTypeValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oSampleTypeDialog);
            }

            this._oSampleTypeDialog.open();
        },

        onSampleTypeConfirm: function (oEvent) {
            const oInput = this.byId("sampleTypeMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: item.getTitle()
                }));
            });

            this.onSampleTypeTokenUpdate();
        },

        onSampleTypeSearch: function (oEvent) {
            const sSearchQuery = oEvent.getParameter("value");
            const oBinding = oEvent.getSource().getBinding("items");

            const oFilter = new Filter({
                filters: [
                    new Filter({ path: "Codedesc", operator: FilterOperator.Contains, value1: sSearchQuery })
                ],
                and: false
            });

            if (sSearchQuery) oBinding.filter([oFilter]);
            else oBinding.filter([]);
        },

        onSampleTypeTokenUpdate: function () { },

        // SYRUP BATCH F4
        _loadSyrupBatchF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            aFilters.push(
                new Filter("MstrChar", FilterOperator.EQ, "USERC1")
            );

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/CharResultF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "SyrupBatchF4Model"
            );
        },

        onSyrupBatchF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadSyrupBatchF4();

            const oView = this.getView();
            if (!this._oSyrupBatchDialog) {
                this._oSyrupBatchDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.SyrupBatchValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oSyrupBatchDialog);
            }

            this._oSyrupBatchDialog.open();
        },

        onSyrupBatchConfirm: function (oEvent) {
            const oInput = this.byId("syrupBatchMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: item.getTitle()
                }));
            });

            this.onSyrupBatchTokenUpdate();
        },

        onSyrupBatchSearch: function (oEvent) {
            const sSearchQuery = oEvent.getParameter("value");
            const oBinding = oEvent.getSource().getBinding("items");

            const oFilter = new Filter({
                filters: [
                    new Filter({ path: "Codedesc", operator: FilterOperator.Contains, value1: sSearchQuery })
                ],
                and: false
            });

            if (sSearchQuery) {
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },

        onSyrupBatchTokenUpdate: function () {

        },

        //Sample Number F4
        _loadSampleNumberF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            aFilters.push(new Filter("MstrChar", FilterOperator.EQ, "USERN2"));

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/CharResultF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "SampleNumberF4Model"
            );
        },

        onSampleNumberF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadSampleNumberF4();

            const oView = this.getView();
            if (!this._oSampleNumberDialog) {
                this._oSampleNumberDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.SampleNumberValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oSampleNumberDialog);
            }

            this._oSampleNumberDialog.open();
        },

        onSampleNumberConfirm: function (oEvent) {
            const oInput = this.byId("sampleNumberMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || [])
                .forEach(item => oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: item.getTitle()
                })));

            this.onSampleNumberTokenUpdate();
        },

        onSampleNumberSearch: function (oEvent) {
            const sQuery = oEvent.getParameter("value");
            const oBinding = oEvent.getSource().getBinding("items");

            if (sQuery) {
                oBinding.filter([
                    new Filter("Codedesc", FilterOperator.Contains, sQuery)
                ]);
            } else {
                oBinding.filter([]);
            }
        },

        onSampleNumberTokenUpdate: function () { },

        // AnalysisDate F4
        _loadAnalysisDateF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            aFilters.push(new Filter("MstrChar", FilterOperator.EQ, "DATE_ANY"));

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/CharResultF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "AnalysisDateF4Model"
            );
        },

        onAnalysisDateF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }

            await this._loadAnalysisDateF4();

            const oView = this.getView();
            if (!this._oAnalysisDateDialog) {
                this._oAnalysisDateDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.AnalysisDateValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oAnalysisDateDialog);
            }

            this._oAnalysisDateDialog.open();
        },

        onAnalysisDateConfirm: function (oEvent) {
            const oInput = this.byId("analysisDateMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || [])
                .forEach(item => oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: item.getTitle()
                })));

            this.onAnalysisDateTokenUpdate();
        },

        onAnalysisDateSearch: function (oEvent) {
            const sQuery = oEvent.getParameter("value");
            const oBinding = oEvent.getSource().getBinding("items");

            if (sQuery) {
                oBinding.filter([
                    new Filter("Codedesc", FilterOperator.Contains, sQuery)
                ]);
            } else {
                oBinding.filter([]);
            }
        },

        onAnalysisDateTokenUpdate: function () { },

        //ArtworkID F4
        _loadArtworkF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            aFilters.push(new Filter("MstrChar", FilterOperator.EQ, "ART_ID"));

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/CharResultF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "ArtworkF4Model"
            );
        },

        onOpenDialogArtworkValueHelp: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }

            await this._loadArtworkF4();

            const oView = this.getView();
            if (!this._oArtworkDialog) {
                this._oArtworkDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.ArtworkValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oArtworkDialog);
            }

            this._oArtworkDialog.open();
        },

        onArtworkConfirm: function (oEvent) {
            const oInput = this.byId("artworkIdMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || [])
                .forEach(item => oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: item.getTitle()
                })));

            this.onArtworkTokenUpdate();
        },

        onArtworkSearch: function (oEvent) {
            const sQuery = oEvent.getParameter("value");
            const oBinding = oEvent.getSource().getBinding("items");

            if (sQuery) {
                oBinding.filter([
                    new Filter("Codedesc", FilterOperator.Contains, sQuery)
                ]);
            } else {
                oBinding.filter([]);
            }
        },

        onArtworkTokenUpdate: function () { },

        // TIMESTAMP F4
        _loadTimestampF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            aFilters.push(
                new Filter("MstrChar", FilterOperator.EQ, "TIME_ST")
            );

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/CharResultF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "TimestampF4Model"
            );
        },

        onTimestampF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadTimestampF4();

            const oView = this.getView();
            if (!this._oTimestampDialog) {
                this._oTimestampDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.TimestampValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oTimestampDialog);
            }

            this._oTimestampDialog.open();
        },

        onTimestampConfirm: function (oEvent) {
            const oInput = this.byId("timestampMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: item.getTitle()
                }));
            });

            this.onTimestampTokenUpdate();
        },

        onTimestampSearch: function (oEvent) {
            const sSearchQuery = oEvent.getParameter("value");
            const oBinding = oEvent.getSource().getBinding("items");

            const oFilter = new Filter({
                filters: [
                    new Filter({ path: "Codedesc", operator: FilterOperator.Contains, value1: sSearchQuery })
                ],
                and: false
            });

            if (sSearchQuery) {
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },

        onTimestampTokenUpdate: function () {

        },

        // Analyst Name F4
        _loadAnalystNameF4: async function () {
            const aPlants = this._getValues("plantMInput");
            const aMaterials = this._getValues("materialMInput");
            const aBatches = this._getValues("batchMInput");
            const aInspLots = this._getValues("inspectionlotMInput");

            if (!aPlants.length) return;

            const aFilters = [];

            aFilters.push(new Filter({
                filters: aPlants.map(p => new Filter("Werk", FilterOperator.EQ, p)),
                and: false
            }));

            aFilters.push(
                new Filter("MstrChar", FilterOperator.EQ, "ANALYST")
            );

            if (aMaterials.length) {
                aFilters.push(new Filter({
                    filters: aMaterials.map(m => new Filter("Matnr", FilterOperator.EQ, m)),
                    and: false
                }));
            }

            if (aBatches.length) {
                aFilters.push(new Filter({
                    filters: aBatches.map(b => new Filter("Charg", FilterOperator.EQ, b)),
                    and: false
                }));
            }

            if (aInspLots.length) {
                aFilters.push(new Filter({
                    filters: aInspLots.map(i => new Filter("Prueflos", FilterOperator.EQ, i)),
                    and: false
                }));
            }

            const aResults = await this._readOData("/CharResultF4Set", aFilters);

            this.getView().setModel(
                new JSONModel({ results: aResults }),
                "AnalystNameF4Model"
            );
        },

        onAnalystNameF4: async function () {
            const sPlant = this._getValues("plantMInput");

            if (!sPlant || sPlant.length === 0) {
                MessageBox.warning("Please select a Plant first.");
                return;
            }
            await this._loadAnalystNameF4();

            const oView = this.getView();
            if (!this._oAnalystNameDialog) {
                this._oAnalystNameDialog = await Fragment.load({
                    id: oView.getId(),
                    name: "com.monsterenergy.qm.zqmsamplelog.fragment.AnalystNameValueHelpDialog",
                    controller: this
                });
                oView.addDependent(this._oAnalystNameDialog);
            }

            this._oAnalystNameDialog.open();
        },

        onAnalystNameConfirm: function (oEvent) {
            const oInput = this.byId("analystNameMInput");
            oInput.removeAllTokens();

            (oEvent.getParameter("selectedItems") || []).forEach(item => {
                oInput.addToken(new Token({
                    key: item.getTitle(),
                    text: item.getTitle()
                }));
            });

            this.onAnalystNameTokenUpdate();
        },
        onAnalystNameSearch: function (oEvent) {
            const sSearchQuery = oEvent.getParameter("value");
            const oBinding = oEvent.getSource().getBinding("items");

            const oFilter = new Filter({
                filters: [
                    new Filter({
                        path: "Codedesc",
                        operator: FilterOperator.Contains,
                        value1: sSearchQuery
                    })
                ],
                and: false
            });

            if (sSearchQuery) {
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },
        onAnalystNameTokenUpdate: function () {

        },

        // HELPER FUNCTIONS
        _clearInput: function (sId) {
            const oInput = this.byId(sId);
            oInput?.removeAllTokens();
        },

        _getValues: function (sId) {
            const oInput = this.byId(sId);
            if (!oInput) {
                return [];
            }

            const values = [];

            (oInput.getTokens() || []).forEach(token => {
                const text = (token.getKey() || token.getText() || "").trim();
                if (text) {
                    values.push(text);
                }
            });

            const typedValue = oInput.getValue && oInput.getValue().trim();
            if (typedValue) {
                const splitValues = typedValue
                    .split(/[,;\s]+/)
                    .map(v => v.trim())
                    .filter(Boolean);

                values.push(...splitValues);
            }
            return Array.from(new Set(values));
        }


    });
});

